import { check, defineFormula, f, refuse } from 'formulast';

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
const BASES: Record<string, number> = { decimal: 10, hex: 16, binary: 2, octal: 8 };
const PREFIX: Record<string, number> = { '0x': 16, '0b': 2, '0o': 8 };

const group = (s: string, n: number) => s.replace(new RegExp(`\\B(?=(.{${n}})+$)`, 'g'), ' ');

export default defineFormula({
  title: 'Hex and binary converter',
  summary:
    'Converts a whole number between decimal, hexadecimal, binary, octal, and any other base.',
  about:
    'Type a number in any base from 2 to 36, or let the prefix decide: 0x for hexadecimal, 0b for binary, and 0o for octal. Spaces and underscores between digits are ignored. Arithmetic is exact for numbers of any length up to the input limit, well past the range of ordinary floating point.',
  tags: ['hexadecimal', 'binary', 'octal', 'decimal', 'radix', 'base conversion', 'hex'],
  inputs: {
    value: f.text({
      label: 'Number',
      maxLength: 256,
      help: 'For example 255, 0xFF, or 0b1111_1111.',
    }),
    from: f.choice({
      label: 'Read as',
      default: 'auto',
      options: {
        auto: 'Detect from prefix',
        decimal: 'Decimal',
        hex: 'Hexadecimal',
        binary: 'Binary',
        octal: 'Octal',
        custom: 'Other base',
      },
    }),
    fromBase: f.integer({
      label: 'Input base, when “Other base”',
      min: 2,
      max: 36,
      default: 36,
      advanced: true,
    }),
    toBase: f.integer({ label: 'Extra output base', min: 2, max: 36, default: 36, advanced: true }),
  },
  outputs: {
    decimal: f.text({ label: 'Decimal' }),
    hex: f.text({ label: 'Hexadecimal' }),
    binary: f.text({ label: 'Binary' }),
    octal: f.text({ label: 'Octal' }),
    other: f.text({ label: 'In the extra base' }),
    bits: f.integer({ label: 'Bits needed', unit: 'bits' }),
  },
  compute: ({ value, from, fromBase, toBase }) => {
    let t = value.trim().toLowerCase().replace(/[\s_]/g, '');
    const negative = t[0] === '-';
    if (negative || t[0] === '+') t = t.slice(1);
    let base = from === 'custom' ? fromBase : (BASES[from] ?? 10);
    const prefixed = PREFIX[t.slice(0, 2)];
    if (prefixed && (from === 'auto' || base === prefixed)) {
      base = prefixed;
      t = t.slice(2);
    }
    check(t.length > 0, 'Enter a number to convert.', 'value');
    let n = 0n;
    const b = BigInt(base);
    for (const ch of t) {
      const d = DIGITS.indexOf(ch);
      if (d < 0 || d >= base) refuse(`“${ch}” is not a digit in base ${base}.`, 'value');
      n = n * b + BigInt(d);
    }
    const sign = negative && n > 0n ? '-' : '';
    const bin = n.toString(2);
    return {
      decimal: sign + n.toString(10),
      hex: `${sign}0x${n.toString(16).toUpperCase()}`,
      binary: sign + group(bin, 4),
      octal: sign + n.toString(8),
      other: `${sign}${n.toString(toBase).toUpperCase()} (base ${toBase})`,
      bits: bin.length,
    };
  },
  examples: [
    {
      title: 'One byte',
      inputs: { value: '255' },
      outputs: { hex: '0xFF', binary: '1111 1111', octal: '377', bits: 8 },
    },
    {
      title: 'From hex',
      inputs: { value: '0xDEADBEEF' },
      outputs: { decimal: '3735928559', bits: 32 },
    },
    {
      title: 'Beyond 64 bits',
      inputs: { value: '18446744073709551616' },
      outputs: { hex: '0x10000000000000000', bits: 65 },
    },
    {
      title: 'Negative base 36',
      inputs: { value: '-zz', from: 'custom', fromBase: 36 },
      outputs: { decimal: '-1295' },
    },
  ],
  refusals: [{ inputs: { value: '102', from: 'binary' }, message: 'not a digit in base 2' }],
});
