import { check, defineFormula, f } from 'formulast';
import { bgcd, readInt } from '../_shared/num';

const mod = (a: bigint, m: bigint) => ((a % m) + m) % m;
function inverse(a: bigint, m: bigint) {
  let [r0, r1, s0, s1] = [m, mod(a, m), 0n, 1n];
  while (r1 !== 0n) {
    const k = r0 / r1;
    [r0, r1, s0, s1] = [r1, r0 - k * r1, s1, s0 - k * s1];
  }
  return mod(s0, m);
}

export default defineFormula({
  title: 'Chinese remainder theorem',
  summary:
    'Finds the smallest whole number that leaves given remainders when divided by several divisors.',
  about:
    'Each row is one condition of the form x ≡ r (mod m): dividing x by m leaves r. The divisors don’t have to be coprime. When two share a factor, the conditions are merged if they agree and reported as contradictory if they don’t. The answer is the smallest solution at or above 0, and every other solution differs from it by a multiple of the least common multiple of the divisors. Numbers up to 30 digits are handled exactly.',
  tags: [
    'chinese remainder theorem',
    'crt',
    'simultaneous congruences',
    'modular arithmetic',
    'remainder',
    'number theory',
    'sunzi',
    'find x given remainders',
  ],
  equation:
    'x ≡ rᵢ (mod mᵢ) for each i\nmerge (r, M) with (rᵢ, mᵢ): g = gcd(M, mᵢ)\nx = r + M · [((rᵢ − r)/g) · (M/g)⁻¹ mod (mᵢ/g)]\nperiod = lcm of all mᵢ',
  sources: [{ title: 'D. E. Knuth, The Art of Computer Programming, Vol. 2, section 4.3.2' }],
  inputs: {
    conditions: f.table({
      label: 'Conditions',
      columns: {
        remainder: f.text({ label: 'Remainder (r)', maxLength: 40 }),
        modulus: f.text({ label: 'Divisor (m)', maxLength: 40 }),
      },
      min: 2,
      max: 20,
    }),
  },
  outputs: {
    solution: f.text({ label: 'Smallest solution x' }),
    period: f.text({ label: 'Repeats every' }),
    general: f.text({ label: 'All solutions' }),
    next: f.list({ label: 'First five solutions', of: f.text({ label: 'x' }) }),
    checks: f.table({
      label: 'Check',
      columns: {
        modulus: f.text({ label: 'Divisor' }),
        quotient: f.text({ label: 'Quotient' }),
        remainder: f.text({ label: 'Remainder' }),
      },
    }),
  },
  compute: ({ conditions }) => {
    const rows = conditions.map((c) => {
      const m = readInt(c.modulus, 'conditions', 30);
      check(m >= 1n, 'Every divisor must be at least 1.', 'conditions');
      return { r: mod(readInt(c.remainder, 'conditions', 30), m), m };
    });
    let r = 0n;
    let M = 1n;
    rows.forEach((row, i) => {
      const g = bgcd(M, row.m);
      const diff = row.r - r;
      check(
        diff % g === 0n,
        `Condition ${i + 1} (remainder ${row.r} mod ${row.m}) contradicts the ones before it, so no number satisfies them all.`,
        'conditions',
      );
      const k = row.m / g;
      if (k > 1n) r += M * mod((diff / g) * inverse(M / g, k), k);
      M *= k;
      r = mod(r, M);
    });
    return {
      solution: String(r),
      period: String(M),
      general: `x = ${r} + ${M}k`,
      next: [0n, 1n, 2n, 3n, 4n].map((k) => String(r + k * M)),
      checks: rows.map((row) => ({
        modulus: String(row.m),
        quotient: String(r / row.m),
        remainder: String(r % row.m),
      })),
    };
  },
  examples: [
    {
      title: 'Sunzi’s classic problem',
      inputs: {
        conditions: [
          { remainder: '2', modulus: '3' },
          { remainder: '3', modulus: '5' },
          { remainder: '2', modulus: '7' },
        ],
      },
      outputs: { solution: '23', period: '105' },
    },
    {
      title: 'Divisors that share a factor',
      inputs: {
        conditions: [
          { remainder: '3', modulus: '4' },
          { remainder: '5', modulus: '6' },
          { remainder: '2', modulus: '9' },
        ],
      },
      outputs: { solution: '11', period: '36' },
    },
    {
      title: 'Large moduli',
      inputs: {
        conditions: [
          { remainder: '123456789', modulus: '1000000007' },
          { remainder: '987654321', modulus: '998244353' },
        ],
      },
      outputs: { solution: '738944697296069633', period: '998244359987710471' },
    },
  ],
  refusals: [
    {
      inputs: {
        conditions: [
          { remainder: '1', modulus: '4' },
          { remainder: '2', modulus: '6' },
        ],
      },
      message: 'contradicts',
    },
  ],
});
