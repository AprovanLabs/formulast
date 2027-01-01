import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('round-trips a budget through the price it allows', () => {
  for (const tradeIn of [0, 5000, 30000])
    for (const owed of [0, 4000, 40000])
      for (const rebateCredit of [false, true]) {
        const deal = {
          rate: 6,
          months: 60,
          down: 2000,
          tradeIn,
          owed,
          taxRate: 8,
          rebate: 1000,
          fees: 600,
          rebateCredit,
        };
        const budget = owed > 30000 ? 900 : 400;
        const a = run(formula, { ...deal, mode: 'price', budget });
        const b = run(formula, { ...deal, price: a.carPrice });
        expect(b.monthly).toBeCloseTo(budget, 6);
        expect(b.financed).toBeCloseTo(a.financed, 6);
      }
});
