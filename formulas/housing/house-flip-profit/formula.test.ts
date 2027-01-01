import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { price: 200000, resale: 320000, rehab: 40000, financed: true };

it('breaks even at the break-even price', () => {
  const { breakEven } = run(formula, base);
  expect(run(formula, { ...base, resale: breakEven }).profit).toBeCloseTo(0, 6);
});

it('adds costs up to the total and ignores loan terms on a cash deal', () => {
  const r = run(formula, base);
  const sum = r.costs.reduce((t: number, c: any) => t + c.cost, 0);
  expect(sum).toBeCloseTo(r.total, 6);
  expect(r.total + r.profit).toBeCloseTo(320000, 6);
  const cash = run(formula, { ...base, financed: false, rate: 30 });
  expect(cash.profit).toBeCloseTo(320000 * 0.93 - 204000 - 44000 - 3600, 6);
  expect(cash.cash).toBeCloseTo(251600, 6);
});

it('leaves out returns that have no meaning', () => {
  const none = {
    buyCosts: 0,
    holding: 0,
    loanShare: 100,
    rehabShare: 100,
    rate: 0,
    points: 0,
    lenderFees: 0,
  };
  expect(run(formula, { ...base, ...none }).roi).toBeNull();
  expect(run(formula, { ...base, resale: 50000 }).annualized).toBeNull();
});
