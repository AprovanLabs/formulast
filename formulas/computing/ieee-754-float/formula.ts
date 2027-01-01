import { check, defineFormula, f, refuse } from 'formulast';
import { hex } from '../_shared/bytes';

// [exponent bits, fraction bits]
const FORMATS = { half: [5, 10], bfloat16: [8, 7], single: [8, 23], double: [11, 52] } as const;
type Format = keyof typeof FORMATS;

/** Exact decimal expansion of m × 2^e. */
function exact(m: bigint, e: number): string {
  if (m === 0n) return '0';
  while ((m & 1n) === 0n) {
    m >>= 1n;
    e++;
  }
  if (e >= 0) return (m << BigInt(e)).toString();
  const digits = (m * 5n ** BigInt(-e)).toString().padStart(-e + 1, '0');
  const cut = digits.length + e;
  return `${digits.slice(0, cut)}.${digits.slice(cut)}`;
}

/** Rounds a finite double to the format, ties to even. Returns the unsigned bit pattern. */
function encode(x: number, E: number, M: number): bigint {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const raw = view.getBigUint64(0);
  if (M === 52) return raw & ((1n << 63n) - 1n);
  const bias = (1 << (E - 1)) - 1;
  const inf = BigInt((1 << E) - 1) << BigInt(M);
  if (x === Infinity) return inf;
  if (x === 0) return 0n;
  const de = Number((raw >> 52n) & 0x7ffn);
  let m = raw & ((1n << 52n) - 1n);
  const e = (de || 1) - 1023;
  if (de) m |= 1n << 52n;
  // value = m × 2^(e − 52). Choose the exponent of the target's last place.
  const lsb = Math.max(e, 1 - bias) - M;
  const drop = lsb - (e - 52);
  if (drop > 60) return 0n;
  const d = BigInt(drop);
  let q = m >> d;
  const rem = m & ((1n << d) - 1n);
  const half = 1n << (d - 1n);
  if (rem > half || (rem === half && q & 1n)) q += 1n;
  // Adding the exponent field to the significand handles carries between the two.
  const bits = (BigInt(lsb + M + bias - 1) << BigInt(M)) + q;
  return bits >= inf ? inf : bits;
}

export default defineFormula({
  title: 'IEEE 754 float',
  summary: 'Shows the bits a floating-point number is stored as and the exact value they hold.',
  about:
    'Floating-point numbers store a sign, an exponent, and a fraction in binary, so most decimal fractions such as 0.1 are rounded to the nearest representable value. Enter a decimal number to see its encoding, or a hex pattern to decode it. The exact value is the full decimal expansion of what is stored. The gap to the next number (one unit in the last place) measures precision at that magnitude. Rounding is to nearest, ties to even. bfloat16 is the 16-bit format common in machine learning.',
  tags: [
    'ieee 754',
    'floating point',
    'float',
    'double',
    'fp16',
    'bfloat16',
    'mantissa',
    'precision',
    'binary',
    'how is a float stored',
  ],
  equation:
    'normal: value = (−1)^s × 1.f × 2^(e − bias)\nsubnormal: value = (−1)^s × 0.f × 2^(1 − bias)\nbias = 2^(E − 1) − 1',
  sources: [
    {
      title: 'IEEE 754-2019, Standard for Floating-Point Arithmetic',
      url: 'https://doi.org/10.1109/IEEESTD.2019.8766229',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Input is',
      default: 'decimal',
      options: { decimal: 'A decimal number', bits: 'Hex bits' },
    }),
    value: f.text({
      label: 'Decimal value',
      maxLength: 80,
      help: 'For example -12.375, 6.02e23, inf, or nan.',
      follows: {
        mode: { bits: { label: 'Hex bits', help: 'For example 0x3DCCCCCD.' } },
      },
    }),
    format: f.choice<Format>({
      label: 'Format',
      default: 'single',
      options: {
        half: 'Half (16-bit)',
        bfloat16: 'bfloat16',
        single: 'Single (32-bit)',
        double: 'Double (64-bit)',
      },
    }),
  },
  outputs: {
    result: f.text({
      label: 'Hex bits',
      follows: { mode: { bits: { label: 'Stored value' } } },
    }),
    hexadecimal: f.text({ label: 'Hex bits' }),
    stored: f.text({ label: 'Stored value' }),
    exactValue: f.text({ label: 'Exact stored value' }),
    kind: f.text({ label: 'Kind' }),
    sign: f.integer({ label: 'Sign bit' }),
    exponentBits: f.text({ label: 'Exponent bits' }),
    exponent: f.optional(f.integer({ label: 'Unbiased exponent' })),
    fractionBits: f.text({ label: 'Fraction bits' }),
    ulp: f.optional(f.text({ label: 'Gap to next value (ulp)' })),
    error: f.optional(f.text({ label: 'Rounding error' })),
  },
  compute: ({ value, format, mode }) => {
    const [E, M] = FORMATS[format];
    const W = 1 + E + M;
    const bias = (1 << (E - 1)) - 1;
    const t = value.trim().replace(/_/g, '');
    let bits: bigint;
    let input: number | null = null;
    if (mode === 'bits') {
      const h = t.replace(/^0x/i, '');
      check(
        /^[0-9a-f]+$/i.test(h) && h.length <= W / 4,
        `Enter up to ${W / 4} hex digits.`,
        'value',
      );
      bits = BigInt(`0x${h}`);
    } else {
      const low = t.toLowerCase();
      if (/^[+-]?(inf|infinity|∞)$/.test(low)) input = low[0] === '-' ? -Infinity : Infinity;
      else if (/^[+-]?nan$/.test(low)) input = NaN;
      else if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(low)) input = Number(low);
      else refuse('Enter a decimal number such as 3.14, -2e-5, inf, or nan.', 'value');
      const neg = input < 0 || Object.is(input, -0);
      const mag = Number.isNaN(input)
        ? (BigInt((1 << E) - 1) << BigInt(M)) | (1n << BigInt(M - 1))
        : encode(Math.abs(input), E, M);
      bits = (neg ? 1n << BigInt(W - 1) : 0n) | mag;
    }
    const sign = Number(bits >> BigInt(W - 1));
    const ef = Number((bits >> BigInt(M)) & BigInt((1 << E) - 1));
    const frac = bits & ((1n << BigInt(M)) - 1n);
    const special = ef === (1 << E) - 1;
    const minus = sign ? '-' : '';
    let stored: string;
    let exactValue: string;
    let kind: string;
    let exponent: number | null = null;
    let ulp: string | null = null;
    let num: number;
    if (special) {
      num = frac ? NaN : sign ? -Infinity : Infinity;
      kind = frac ? 'Not a number' : 'Infinity';
      stored = exactValue = frac ? 'NaN' : `${minus}Infinity`;
    } else {
      exponent = (ef || 1) - bias;
      const m = ef ? frac | (1n << BigInt(M)) : frac;
      const lsb = exponent - M;
      const scale = (v: number) => v * 2 ** Math.trunc(lsb / 2) * 2 ** (lsb - Math.trunc(lsb / 2));
      const mag = scale(Number(m));
      num = sign ? -mag : mag;
      kind = ef ? 'Normal' : frac ? 'Subnormal' : 'Zero';
      stored = minus + String(mag);
      exactValue = minus + exact(m, lsb);
      ulp = String(scale(1));
    }
    const h = `0x${hex(bits, W / 4)}`;
    const diff =
      input !== null && Number.isFinite(input) && Number.isFinite(num) ? num - input : null;
    return {
      result: mode === 'bits' ? stored : h,
      hexadecimal: h,
      stored,
      exactValue,
      kind,
      sign,
      exponentBits: ef.toString(2).padStart(E, '0'),
      exponent,
      fractionBits: frac.toString(2).padStart(M, '0'),
      ulp,
      error: diff === null || !Number.isFinite(diff) ? null : String(diff),
    };
  },
  examples: [
    {
      title: '0.1 in single precision',
      inputs: { value: '0.1' },
      outputs: {
        hexadecimal: '0x3DCCCCCD',
        exactValue: '0.100000001490116119384765625',
        exponent: -4,
        exponentBits: '01111011',
        kind: 'Normal',
      },
    },
    {
      title: 'Decode a double',
      inputs: { value: '0x400921FB54442D18', format: 'double', mode: 'bits' },
      outputs: {
        result: '3.141592653589793',
        exactValue: '3.141592653589793115997963468544185161590576171875',
        exponent: 1,
      },
    },
    {
      title: 'Negative half precision',
      inputs: { value: '-2.5', format: 'half' },
      outputs: { hexadecimal: '0xC100', exactValue: '-2.5', sign: 1, error: '0' },
    },
    {
      title: 'Overflow in half precision',
      inputs: { value: '65520', format: 'half' },
      outputs: { hexadecimal: '0x7C00', kind: 'Infinity' },
    },
    {
      title: 'Smallest subnormal double',
      inputs: { value: '1', format: 'double', mode: 'bits' },
      outputs: {
        kind: 'Subnormal',
        stored: '5e-324',
        exactValue:
          '0.000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000004940656458412465441765687928682213723650598026143247644255856825006755072702087518652998363616359923797965646954457177309266567103559397963987747960107818781263007131903114045278458171678489821036887186360569987307230500063874091535649843873124733972731696151400317153853980741262385655911710266585566867681870395603106249319452715914924553293054565444011274801297099995419319894090804165633245247571478690147267801593552386115501348035264934720193790268107107491703332226844753335720832431936092382893458368060106011506169809753078342277318329247904982524730776375927247874656084778203734469699533647017972677717585125660551199131504891101451037862738167250955837389733598993664809941164205702637090279242767544565229087538682506419718265533447265625',
      },
    },
    {
      title: 'bfloat16 rounding',
      inputs: { value: '3.14159', format: 'bfloat16' },
      outputs: { hexadecimal: '0x4049', exactValue: '3.140625' },
    },
    {
      title: 'Large double',
      inputs: { value: '1.5e300', format: 'double' },
      outputs: {
        hexadecimal: '0x7E41EB2D66005835',
        exactValue:
          '1500000000000000078757140382806630373056702871662238732373781173267703686983362293679557062620671796065556665749325817265413784853040645863467188277180060474272580801389863705606745350692182135089053429852456199917621678558451461320111979114170213741868888183230085264257173504208294580298189100810240',
        stored: '1.5e+300',
      },
    },
    {
      title: 'Negative zero',
      inputs: { value: '-0' },
      outputs: { hexadecimal: '0x80000000', kind: 'Zero', stored: '-0' },
    },
  ],
  refusals: [{ inputs: { value: '1.2.3' }, message: 'decimal number' }],
});
