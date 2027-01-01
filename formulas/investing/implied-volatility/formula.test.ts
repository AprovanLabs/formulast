import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import { bsm } from '../_shared/options';
import formula from './formula';

it('recovers the volatility used to price an option', () => {
  for (const type of ['call', 'put'] as const)
    for (const strike of [85, 100, 120])
      for (const days of [20, 200, 1000])
        for (const volatility of [12, 40, 150]) {
          const base = { spot: 100, strike, days, rate: 3, dividend: 1.5 };
          const price = bsm({ ...base, volatility })[type];
          if (price < 0.05) continue;
          const o = bsm({ ...base, volatility });
          const floor = Math.max(0, (type === 'call' ? 1 : -1) * (100 * o.dq - strike * o.dr));
          if (price - floor < 0.05) continue;
          expect(run(formula, { ...base, type, price }).volatility).toBeCloseTo(volatility, 6);
        }
});

it('keeps the range above zero', () => {
  const o = run(formula, { price: 60, spot: 100, strike: 100, days: 730, rate: 0 });
  expect(o.movePct).toBeGreaterThan(100);
  expect(o.low).toBe(0);
});
