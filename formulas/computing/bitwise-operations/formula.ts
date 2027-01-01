import { check, defineFormula, f, refuse } from 'formulast';
import { hex } from '../_shared/bytes';

const OPS = {
  and: 'AND (a & b)',
  or: 'OR (a | b)',
  xor: 'XOR (a ^ b)',
  nand: 'NAND',
  nor: 'NOR',
  not: 'NOT (~a)',
  shl: 'Shift left (a << b)',
  shr: 'Shift right, logical (a >>> b)',
  sar: 'Shift right, arithmetic (a >> b)',
  rol: 'Rotate left',
  ror: 'Rotate right',
} as const;
type Op = keyof typeof OPS;

const TWO = (Object.keys(OPS) as Op[]).filter((o) => o !== 'not');
const SHIFT = { label: 'Places to shift' };
const TURN = { label: 'Places to rotate' };

function read(text: string, w: number, field: string): bigint {
  const m = /^([+-]?)(0x[0-9a-f]+|0b[01]+|0o[0-7]+|\d+)$/.exec(
    text.toLowerCase().replace(/[\s_]/g, ''),
  );
  if (!m) refuse('Enter a whole number such as 202, 0xCA, or 0b11001010.', field);
  const v = (m[1] === '-' ? -1n : 1n) * BigInt(m[2]);
  check(
    v >= -(1n << BigInt(w - 1)) && v < 1n << BigInt(w),
    `That number does not fit in ${w} bits.`,
    field,
  );
  return BigInt.asUintN(w, v);
}

const bitsOf = (v: bigint, w: number) => v.toString(2).padStart(w, '0');
const grouped = (v: bigint, w: number) => bitsOf(v, w).match(/.{4}/g)!.join(' ');

export default defineFormula({
  title: 'Bitwise operations',
  summary: 'Applies AND, OR, XOR, NOT, shifts, and rotations to fixed-width integers.',
  about:
    'Bitwise operations work on each bit of an integer and are used for flags, masks, and packed fields. Operands may be decimal, hex (0x), binary (0b), or octal (0o). Negative numbers use two’s complement, and bits shifted past the chosen width are dropped. For shifts and rotations, the second operand is the number of places. A logical right shift fills with zeros, while an arithmetic one copies the sign bit.',
  tags: [
    'bitwise',
    'and',
    'xor',
    'bit shift',
    'bitmask',
    'binary',
    'twos complement',
    'popcount',
    'rotate',
    'how to xor two numbers',
  ],
  inputs: {
    a: f.text({ label: 'First operand (a)', maxLength: 100 }),
    operation: f.choice<Op>({ label: 'Operation', default: 'and', options: OPS }),
    b: f.text({
      label: 'Second operand (b)',
      maxLength: 100,
      default: '0',
      when: { operation: TWO },
      follows: { operation: { shl: SHIFT, shr: SHIFT, sar: SHIFT, rol: TURN, ror: TURN } },
    }),
    width: f.choice({
      label: 'Width',
      default: 'w8',
      options: { w8: '8 bits', w16: '16 bits', w32: '32 bits', w64: '64 bits' },
    }),
  },
  outputs: {
    unsigned: f.text({ label: 'Result (unsigned)' }),
    signed: f.text({ label: 'Signed' }),
    hexadecimal: f.text({ label: 'Hexadecimal' }),
    binary: f.text({ label: 'Binary' }),
    ones: f.integer({ label: 'Bits set' }),
    rows: f.table({
      label: 'Bit patterns',
      columns: { name: f.text({ label: 'Value' }), bits: f.text({ label: 'Bits' }) },
    }),
  },
  compute: ({ a, operation, b, width }) => {
    const w = Number(width.slice(1));
    const x = read(a, w, 'a');
    const shift = ['shl', 'shr', 'sar', 'rol', 'ror'].includes(operation);
    let y = 0n;
    if (shift) {
      const t = b.trim();
      check(
        /^\d{1,6}$/.test(t) || /^0x[0-9a-f]{1,5}$/i.test(t),
        'Enter the number of places to shift as a whole number.',
        'b',
      );
      y = BigInt(t);
    } else if (operation !== 'not') y = read(b, w, 'b');
    const W = BigInt(w);
    const s = y > W ? W : y;
    const r = y % W;
    const raw: Record<Op, () => bigint> = {
      and: () => x & y,
      or: () => x | y,
      xor: () => x ^ y,
      nand: () => ~(x & y),
      nor: () => ~(x | y),
      not: () => ~x,
      shl: () => x << s,
      shr: () => x >> s,
      sar: () => BigInt.asIntN(w, x) >> s,
      rol: () => (x << r) | (x >> (W - r)),
      ror: () => (x >> r) | (x << (W - r)),
    };
    const v = BigInt.asUintN(w, raw[operation]());
    const rows = [{ name: 'a', bits: bitsOf(x, w) }];
    if (!shift && operation !== 'not') rows.push({ name: 'b', bits: bitsOf(y, w) });
    rows.push({ name: 'Result', bits: bitsOf(v, w) });
    return {
      unsigned: v.toString(),
      signed: BigInt.asIntN(w, v).toString(),
      hexadecimal: `0x${hex(v, w / 4)}`,
      binary: grouped(v, w),
      ones: bitsOf(v, w).replace(/0/g, '').length,
      rows,
    };
  },
  examples: [
    {
      title: 'Mask off the low nibble',
      inputs: { a: '0xCA', operation: 'and', b: '0x0F' },
      outputs: { unsigned: '10', hexadecimal: '0x0A', binary: '0000 1010', ones: 2 },
    },
    {
      title: 'XOR two bytes',
      inputs: { a: '0b11001100', operation: 'xor', b: '0b10101010' },
      outputs: { unsigned: '102', binary: '0110 0110' },
    },
    {
      title: 'Invert in 16 bits',
      inputs: { a: '1', operation: 'not', width: 'w16' },
      outputs: { unsigned: '65534', signed: '-2', hexadecimal: '0xFFFE', ones: 15 },
    },
    {
      title: 'Arithmetic shift of a negative',
      inputs: { a: '-16', operation: 'sar', b: '2', width: 'w32' },
      outputs: { signed: '-4', hexadecimal: '0xFFFFFFFC' },
    },
    {
      title: 'Rotate left',
      inputs: { a: '0b10010001', operation: 'rol', b: '3' },
      outputs: { binary: '1000 1100' },
    },
    {
      title: '64-bit OR',
      inputs: { a: '0xFFFFFFFF00000000', operation: 'or', b: '0xDEADBEEF', width: 'w64' },
      outputs: { unsigned: '18446744073150512879', signed: '-559038737' },
    },
  ],
  refusals: [{ inputs: { a: '256' }, message: 'does not fit in 8 bits' }],
});
