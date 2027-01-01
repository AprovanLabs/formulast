import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('round-trips a target payout through the forward calculation', () => {
  for (const rate of [0, 0.8, 2.9, 50])
    for (const fixed of [0, 0.3, 8])
      for (const cap of [null, 1, 5, 100])
        for (const target of [0.5, 20, 600, 620, 625, 10000]) {
          const fees = { rate, fixed, cap };
          const back = run(formula, { ...fees, mode: 'charge', target });
          expect(back.payout).toBeCloseTo(target, 8);
          const fwd = run(formula, { ...fees, amount: back.charge });
          expect(fwd.payout).toBeCloseTo(target, 8);
          if (cap !== null) expect(back.fee).toBeLessThanOrEqual(cap);
        }
});

it('refuses a payment the fees consume', () =>
  expect(refusal(formula, { amount: 1, rate: 0, fixed: 1 })).toContain('whole payment'));
