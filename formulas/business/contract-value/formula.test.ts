import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('spreads phases that cross year boundaries', () => {
  const r = run(formula, {
    phases: [
      { months: 5, price: 100 },
      { months: 22, price: 200, discount: 50 },
      { months: 10, price: 300 },
    ],
    fees: 700,
  });
  expect(r.years.map((y: any) => y.subscription)).toEqual([1200, 1200, 3000, 300]);
  expect(r.years.map((y: any) => y.length)).toEqual([12, 12, 12, 1]);
  expect(r.years.reduce((t: number, y: any) => t + y.total, 0)).toBe(r.tcv);
  expect(r.tcv).toBe(6400);
});

it('refuses a contract with no price', () =>
  expect(refusal(formula, { phases: [{ months: 3, price: 0 }] })).toContain('price'));
