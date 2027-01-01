import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const divisors = {
  dhondt: (k: number) => k + 1,
  sainte: (k: number) => 2 * k + 1,
  modified: (k: number) => (k === 0 ? 1.4 : 2 * k + 1),
  hill: (k: number) => Math.sqrt(k * (k + 1)),
};

it('matches handing out seats one at a time', () => {
  let seed = 7;
  const next = () => {
    seed = (seed * 48271) % 2147483647;
    return seed;
  };
  for (let trial = 0; trial < 20; trial++) {
    const v = Array.from({ length: 2 + (next() % 10) }, () => 1 + (next() % 5000));
    const seats = v.length + (next() % 200);
    const r = run(formula, { parties: v.map((votes, i) => ({ name: `P${i}`, votes })), seats });
    for (const [m, div] of Object.entries(divisors)) {
      const s = v.map(() => 0);
      for (let k = 0; k < seats; k++) {
        let b = 0;
        for (let i = 1; i < v.length; i++) {
          const c =
            div(s[i]) === 0 || div(s[b]) === 0
              ? div(s[b]) - div(s[i])
              : v[i] * div(s[b]) - v[b] * div(s[i]);
          if (c > 0 || (c === 0 && v[i] > v[b])) b = i;
        }
        s[b]++;
      }
      expect(r.compare.map((row: Record<string, number>) => row[m])).toEqual(s);
    }
  }
});
