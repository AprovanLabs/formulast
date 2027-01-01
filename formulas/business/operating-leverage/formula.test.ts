import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('matches the multiples while pretax income stays positive', () => {
  for (const change of [-12, -5, 0, 7, 40])
    for (const interest of [0, 5000, 20000]) {
      const r = run(formula, {
        sales: 500000,
        variable: 300000,
        fixed: 150000,
        change,
        interest,
        tax: 21,
      });
      expect(r.operatingChange).toBeCloseTo(r.dol * change, 8);
      expect(r.netChange).toBeCloseTo(r.dtl * change, 8);
      expect(r.dtl).toBeCloseTo(r.dol * r.dfl, 8);
    }
});

it('breaks even at the reported sales', () => {
  const base = { sales: 400000, variable: 250000, fixed: 90000 };
  const { breakEven } = run(formula, base);
  const r = run(formula, { ...base, change: (breakEven / base.sales - 1) * 100 });
  expect(r.newOperating).toBeCloseTo(0, 6);
});

it('hides financial leverage when interest exceeds operating income', () => {
  const r = run(formula, { sales: 1000, variable: 500, fixed: 400, interest: 150 });
  expect(r.dol).toBe(5);
  expect(r.dfl).toBeNull();
  expect(r.netChange).toBeNull();
});

it('refuses negative contribution', () =>
  expect(refusal(formula, { sales: 100, variable: 100, fixed: 0 })).toContain('exceed'));
