import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('returns the coupon rate at par', () => {
  for (const frequency of ['annually', 'semiannually', 'quarterly', 'monthly'])
    expect(run(formula, { price: 1000, coupon: 6.5, years: 30, frequency }).ytm).toBeCloseTo(
      6.5,
      8,
    );
});
