import { check, defineFormula, f, refuse } from 'formulast';

type Rounding = 'nearest' | 'even' | 'floor' | 'ceil' | 'zero';

/** Exact value of a decimal string as a fraction. */
function readDecimal(text: string): [bigint, bigint] {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d{1,3}))?$/i.exec(text.trim().replace(/^−/, '-'));
  if (!m || !(m[2] || m[3])) refuse('Enter a decimal number such as -3.25.', 'value');
  const frac = m[3] ?? '';
  const exp = Number(m[4] ?? 0) - frac.length;
  check(Math.abs(exp) <= 200, 'That exponent is out of range.', 'value');
  let num = BigInt(m[2] + frac || '0');
  if (m[1] === '-') num = -num;
  return exp >= 0 ? [num * 10n ** BigInt(exp), 1n] : [num, 10n ** BigInt(-exp)];
}

function divide(num: bigint, den: bigint, mode: Rounding): bigint {
  const neg = num < 0n;
  const a = neg ? -num : num;
  let q = a / den;
  const r = a % den;
  if (r !== 0n) {
    const twice = 2n * r;
    const bump =
      mode === 'nearest'
        ? twice >= den
        : mode === 'even'
          ? twice > den || (twice === den && q % 2n === 1n)
          : mode === 'floor'
            ? neg
            : mode === 'ceil'
              ? !neg
              : false;
    if (bump) q += 1n;
  }
  return neg ? -q : q;
}

/** Exact decimal text of raw / 2^frac. */
function show(raw: bigint, frac: number): string {
  const neg = raw < 0n;
  const a = neg ? -raw : raw;
  const digits = (a * 5n ** BigInt(frac)).toString().padStart(frac + 1, '0');
  const whole = digits.slice(0, digits.length - frac);
  const rest = digits.slice(digits.length - frac).replace(/0+$/, '');
  return `${neg ? '-' : ''}${whole}${rest ? `.${rest}` : ''}`;
}

export default defineFormula({
  title: 'Fixed-point conversion',
  summary: 'Converts between real numbers and fixed-point integers, with range and rounding error.',
  about:
    'A fixed-point number is an integer that stands for its value divided by 2 to the power of the fractional bits. Set the total word length and how many bits sit after the binary point. Naming varies: a signed 16-bit word with 15 fractional bits is called Q15, Q1.15 when the sign bit is counted, and Q0.15 when it is not. Signed values use two’s complement. Rounding works on the exact decimal you type. When decoding, hex and binary are read as raw bit patterns and decimal as the stored integer.',
  tags: [
    'fixed point',
    'q format',
    'q15',
    'q16.16',
    'q number',
    'dsp',
    'embedded',
    'fpga',
    'how to convert float to q15',
  ],
  equation:
    'raw = round(x × 2^f)\nx = raw ÷ 2^f\nresolution = 2^(−f)\nsigned range = −2^(w−f−1) to 2^(w−f−1) − 2^(−f)',
  sources: [
    {
      title: 'Arm, CMSIS-DSP software library documentation',
      url: 'https://arm-software.github.io/CMSIS-DSP/latest/',
    },
  ],
  inputs: {
    direction: f.choice({
      label: 'Convert',
      default: 'encode',
      options: { encode: 'Real number to fixed point', decode: 'Fixed point to real number' },
    }),
    value: f.text({
      label: 'Real number',
      maxLength: 80,
      follows: {
        direction: {
          decode: {
            label: 'Stored integer',
            help: 'Decimal, or a raw pattern such as 0x7FFF or 0b1010.',
          },
        },
      },
    }),
    width: f.integer({ label: 'Word length', unit: 'bits', min: 2, max: 64, default: 16 }),
    frac: f.integer({ label: 'Fractional bits', unit: 'bits', min: 0, max: 64, default: 8 }),
    signed: f.boolean({ label: 'Signed', default: true }),
    rounding: f.choice<Rounding>({
      label: 'Rounding',
      default: 'nearest',
      when: { direction: 'encode' },
      options: {
        nearest: 'Nearest, halves away from zero',
        even: 'Nearest, halves to even',
        floor: 'Down (toward −∞)',
        ceil: 'Up (toward +∞)',
        zero: 'Toward zero',
      },
    }),
    overflow: f.choice({
      label: 'Out of range',
      default: 'saturate',
      when: { direction: 'encode' },
      options: { saturate: 'Saturate', wrap: 'Wrap around', refuse: 'Refuse' },
    }),
  },
  outputs: {
    raw: f.text({ label: 'Stored integer' }),
    represented: f.text({ label: 'Represented value' }),
    hex: f.text({ label: 'Hex' }),
    binary: f.text({ label: 'Binary' }),
    error: f.optional(f.number({ label: 'Error (represented − input)' })),
    status: f.optional(f.text({ label: 'Overflow' })),
    format: f.text({ label: 'Format' }),
    resolution: f.text({ label: 'Resolution' }),
    minimum: f.text({ label: 'Smallest value' }),
    maximum: f.text({ label: 'Largest value' }),
  },
  headline: { direction: { decode: 'represented' } },
  compute: (i) => {
    const { width: w, frac, signed } = i;
    const intBits = w - frac - (signed ? 1 : 0);
    check(
      intBits >= 0,
      `A ${signed ? 'signed' : 'unsigned'} ${w}-bit word has at most ${w - (signed ? 1 : 0)} fractional bits.`,
      'frac',
    );
    const span = 1n << BigInt(w);
    const lo = signed ? -(span >> 1n) : 0n;
    const hi = lo + span - 1n;
    const scale = 1n << BigInt(frac);
    let raw: bigint;
    let error: number | null = null;
    let status: string | null = null;
    if (i.direction === 'encode') {
      const [num, den] = readDecimal(i.value);
      raw = divide(num * scale, den, i.rounding);
      if (raw < lo || raw > hi) {
        if (i.overflow === 'refuse')
          refuse(`That is outside the range ${show(lo, frac)} to ${show(hi, frac)}.`, 'value');
        if (i.overflow === 'saturate') {
          raw = raw < lo ? lo : hi;
          status = 'Saturated at the limit';
        } else {
          raw = ((((raw - lo) % span) + span) % span) + lo;
          status = 'Wrapped around';
        }
      }
      const diff = raw * den - num * scale;
      error = Number(diff) / Number(den * scale);
    } else {
      const t = i.value.trim().replace(/[_\s]/g, '').replace(/^−/, '-');
      if (/^0x[0-9a-f]+$/i.test(t) || /^0b[01]+$/i.test(t)) {
        const bits = BigInt(t);
        check(bits < span, `That pattern is wider than ${w} bits.`, 'value');
        raw = bits > hi ? bits - span : bits;
      } else {
        check(
          /^[+-]?\d+$/.test(t),
          'Enter a whole number, or a pattern starting with 0x or 0b.',
          'value',
        );
        raw = BigInt(t);
        check(
          raw >= lo && raw <= hi,
          `The stored integer must be between ${lo} and ${hi}.`,
          'value',
        );
      }
    }
    const bits = raw < 0n ? raw + span : raw;
    const b = bits.toString(2).padStart(w, '0');
    return {
      raw: raw.toString(),
      represented: show(raw, frac),
      hex: `0x${bits
        .toString(16)
        .toUpperCase()
        .padStart(Math.ceil(w / 4), '0')}`,
      binary: frac === 0 || frac === w ? b : `${b.slice(0, w - frac)}.${b.slice(w - frac)}`,
      error,
      status,
      format: signed ? `Q${intBits + 1}.${frac} (sign bit counted)` : `UQ${intBits}.${frac}`,
      resolution: show(1n, frac),
      minimum: show(lo, frac),
      maximum: show(hi, frac),
    };
  },
  examples: [
    {
      title: 'Pi in signed Q8.8',
      inputs: { value: '3.14159', width: 16, frac: 8 },
      outputs: {
        raw: '804',
        hex: '0x0324',
        binary: '00000011.00100100',
        represented: '3.140625',
        error: -0.000965,
        minimum: '-128',
        maximum: '127.99609375',
      },
    },
    {
      title: 'Negative value in Q15',
      inputs: { value: '-0.5', width: 16, frac: 15 },
      outputs: { raw: '-16384', hex: '0xC000', resolution: '0.000030517578125', error: 0 },
    },
    {
      title: 'Saturating 1.0 in Q15',
      inputs: { value: '1', width: 16, frac: 15 },
      outputs: { raw: '32767', hex: '0x7FFF', status: 'Saturated at the limit' },
    },
    {
      title: 'Wrapping an unsigned byte',
      inputs: { value: '16.5', width: 8, frac: 4, signed: false, overflow: 'wrap' },
      outputs: { raw: '8', represented: '0.5', maximum: '15.9375' },
    },
    {
      title: 'Rounding a negative half down',
      inputs: { value: '-0.125', width: 8, frac: 2, rounding: 'floor' },
      outputs: { raw: '-1', represented: '-0.25' },
    },
    {
      title: 'Decoding Q16.16',
      inputs: { direction: 'decode', value: '0xFFFE8000', width: 32, frac: 16 },
      outputs: { raw: '-98304', represented: '-1.5' },
    },
  ],
  refusals: [
    { inputs: { value: '2', frac: 15, overflow: 'refuse' }, message: 'outside the range' },
    { inputs: { value: '1', width: 8, frac: 8 }, message: 'at most 7' },
  ],
});
