import { check, defineFormula, f } from 'formulast';
import { finite, out } from '../_shared/num';

/** The whole number a double stands for in decimal, so 1e23 reads as 1 followed by 23 zeros. */
function whole(b: number): bigint {
  if (Number.isSafeInteger(b)) return BigInt(b);
  const [mantissa, exp] = Math.abs(b).toExponential().split('e+');
  const digits = mantissa.replace('.', '');
  const v = BigInt(digits + '0'.repeat(Number(exp) + 1 - digits.length));
  return b < 0 ? -v : v;
}

/** Exact integer power as text. */
function exact(b: number, e: number): string | null {
  if (!Number.isInteger(b) || !Number.isInteger(e) || e < 0) return null;
  if (Math.abs(b) <= 1) return String(b ** e);
  return String(whole(b) ** BigInt(e));
}

function root(x: number, n: number): number {
  const r =
    n === 2 ? Math.sqrt(Math.abs(x)) : n === 3 ? Math.cbrt(Math.abs(x)) : Math.abs(x) ** (1 / n);
  const near = Math.round(r);
  const snapped =
    near > 0 && Math.abs(r - near) < 1e-10 * near && near ** n === Math.abs(x) ? near : r;
  return x < 0 ? -snapped : snapped;
}

export default defineFormula({
  title: 'Exponents and roots',
  summary: 'Raises a number to a power or takes its square, cube, or nth root.',
  about:
    'Choose a power to compute xʸ, or a root to compute the yth root of x. Whole-number powers also come back digit for digit. Bases above about 9 × 10¹⁵ are read as their shortest decimal form, so 1e23 counts as 1 followed by 23 zeros. Odd whole roots of negative numbers are real; even roots and fractional powers of negatives have no real value and are declined. Results beyond roughly 10³⁰⁸ are out of range.',
  tags: [
    'power',
    'exponent',
    'square root',
    'cube root',
    'nth root',
    'radical',
    'squared',
    'exponentiation',
    'what is x to the power of y',
  ],
  equation: 'power = xʸ\nroot = ʸ√x = x^(1/y)',
  inputs: {
    mode: f.choice({
      label: 'Compute',
      default: 'power',
      options: { power: 'x raised to y', root: 'yth root of x' },
    }),
    x: f.number({ label: 'x', min: -1e300, max: 1e300 }),
    y: f.number({
      label: 'y (exponent or root index)',
      min: -1e6,
      max: 1e6,
      default: 2,
      follows: { mode: { power: { label: 'Exponent (y)' }, root: { label: 'Root index (y)' } } },
    }),
  },
  outputs: {
    result: out('Result'),
    expression: f.text({ label: 'Expression' }),
    exact: f.optional(f.text({ label: 'Exact value' })),
    digits: f.optional(f.integer({ label: 'Digits before the decimal point' })),
  },
  compute: ({ mode, x, y }) => {
    let result: number;
    let expression: string;
    let digits: number | null = null;
    let full: string | null = null;
    if (mode === 'power') {
      check(!(x === 0 && y < 0), 'Zero can’t be raised to a negative power.', 'y');
      check(
        x >= 0 || Number.isInteger(y),
        'A negative number needs a whole-number exponent. Try root mode for odd roots.',
        'y',
      );
      result = finite(x ** y, 'y');
      check(result !== 0 || x === 0, 'The result is too small to represent.', 'y');
      expression = `${x < 0 ? `(${x})` : x}^${y}`;
      full = exact(x, y);
      if (full) digits = full.replace('-', '').length;
    } else {
      check(y !== 0, 'The root index can’t be zero.', 'y');
      check(
        x >= 0 || (Number.isInteger(y) && Math.abs(y) % 2 === 1),
        'Only odd whole roots of a negative number are real.',
        'y',
      );
      check(!(x === 0 && y < 0), 'Zero has no negative root.', 'y');
      result = finite(root(x, y), 'y');
      const arg = x < 0 ? `(${x})` : `${x}`;
      expression = y === 2 ? `√${arg}` : y === 3 ? `∛${arg}` : `${arg}^(1/${y < 0 ? `(${y})` : y})`;
    }
    if (digits === null && Math.abs(result) >= 1)
      digits = Number(Math.abs(result).toExponential().split('e')[1]) + 1;
    return { result, expression, exact: full, digits };
  },
  examples: [
    {
      title: 'Two to the 64th',
      inputs: { x: 2, y: 64 },
      outputs: { result: 1.844674407e19, exact: '18446744073709551616', digits: 20 },
    },
    {
      title: 'Negative exponent',
      inputs: { x: 5, y: -3 },
      outputs: { result: 0.008, exact: null },
    },
    {
      title: 'Square root of 10',
      inputs: { mode: 'root', x: 10, y: 2 },
      outputs: { result: 3.16227766 },
    },
    { title: 'Fifth root', inputs: { mode: 'root', x: 3125, y: 5 }, outputs: { result: 5 } },
    {
      title: 'Cube root of a negative',
      inputs: { mode: 'root', x: -27, y: 3 },
      outputs: { result: -3 },
    },
    {
      title: 'Square of a very large base',
      inputs: { x: 1e23, y: 2 },
      outputs: { result: 1e46, exact: `1${'0'.repeat(46)}`, digits: 47 },
    },
  ],
  refusals: [
    { inputs: { mode: 'root', x: -16, y: 2 }, message: 'odd whole roots' },
    { inputs: { x: 10, y: 400 }, message: 'too large' },
  ],
});
