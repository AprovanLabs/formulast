import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { value: 600000, owed: 300000, draw: 60000, rate: 8 };

it('matches a closed-form repayment and ends at zero', () => {
  const r = run(formula, base);
  const m = 0.08 / 12;
  const pay = (60000 * m) / (1 - (1 + m) ** -240);
  expect(r.repayPayment).toBeCloseTo(pay, 6);
  expect(r.repayInterest).toBeCloseTo(pay * 240 - 60000, 4);
  expect(r.schedule).toHaveLength(30);
  expect(r.schedule[29].balance).toBe(0);
});

it('stops charging once extra principal clears the balance', () => {
  // 12 payments of 5,000 clear the loan in the first year.
  const r = run(formula, { ...base, extra: 5000 });
  const interest = 5000 * 78 * (0.08 / 12);
  expect(r.drawInterest).toBeCloseTo(interest, 6);
  expect(r.startBalance).toBe(0);
  expect(r.repayPayment).toBe(0);
  expect(r.schedule[1].monthly).toBe(0);
});

it('handles a zero rate and refuses too large a draw', () => {
  const r = run(formula, { ...base, rate: 0 });
  expect(r.repayPayment).toBeCloseTo(250, 9);
  expect(r.interest).toBe(0);
  expect(refusal(formula, { ...base, draw: 210001 })).toContain('credit limit');
});
