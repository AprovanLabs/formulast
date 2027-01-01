import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const expenses = [
  { item: 'Food', cost: 50, every: 'monthly' },
  { item: 'Crate', cost: 80, every: 'once' },
];

it('equals the first year over a single year', () => {
  const r = run(formula, { expenses, years: 1, rise: 5 });
  expect(r.lifetime).toBe(r.firstYear);
  expect(r.lastYear).toBeNull();
});

it('keeps shares at 100 and handles free items', () => {
  const r = run(formula, { expenses });
  expect(r.breakdown.reduce((t: number, b: any) => t + b.share, 0)).toBeCloseTo(100);
  const free = run(formula, { expenses: [{ item: ' ', cost: 0 }] });
  expect(free.breakdown[0]).toEqual({ item: 'Expense 1', amount: 0, share: 0 });
});
