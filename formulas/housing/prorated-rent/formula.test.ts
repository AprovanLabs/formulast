import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('charges one full month for a whole month under every method', () => {
  for (const method of ['actual', 'thirty', 'year'])
    for (const start of ['2027-01-01', '2027-02-01', '2028-02-01', '2027-04-01'])
      expect(run(formula, { rent: 1234.56, start, method }).due).toBe(1234.56);
});

it('splits a month exactly between two tenants on actual days', () => {
  const a = run(formula, { rent: 2000, start: '2027-07-01', end: '2027-07-12' });
  const b = run(formula, { rent: 2000, start: '2027-07-13' });
  expect(a.days + b.days).toBe(31);
  expect(a.due + b.due).toBeCloseTo(2000, 9);
});
