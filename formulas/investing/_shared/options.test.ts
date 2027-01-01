import { expect, it } from 'vitest';
import { bsm, cdf } from './options';

it('matches reference normal probabilities', () => {
  // Reference values from scipy.stats.norm.cdf.
  expect(cdf(0)).toBeCloseTo(0.5, 14);
  expect(cdf(1.96)).toBeCloseTo(0.9750021048517795, 13);
  expect(cdf(-3)).toBeCloseTo(0.0013498980316300946, 14);
  expect(cdf(-8) / 6.22096057427174e-16).toBeCloseTo(1, 6);
});

it('holds put–call parity', () => {
  for (const spot of [20, 95, 100, 180])
    for (const days of [1, 45, 900]) {
      const o = bsm({ spot, strike: 100, days, volatility: 35, rate: 4, dividend: 2 });
      expect(o.call - o.put).toBeCloseTo(spot * o.dq - 100 * o.dr, 8);
    }
});
