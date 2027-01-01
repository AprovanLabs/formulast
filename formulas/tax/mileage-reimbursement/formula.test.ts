import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('pays the same however the distance is split across trips', () => {
  const tier = { rate: 0.7, tiered: true, threshold: 1000, secondRate: 0.4, prior: 300 };
  const one = run(formula, { ...tier, trips: [{ distance: 1200 }] });
  const many = run(formula, { ...tier, trips: [{ distance: 100, roundTrip: true, times: 6 }] });
  const split = run(formula, {
    ...tier,
    trips: [250, 400, 50, 500].map((distance) => ({ distance })),
  });
  expect(one.total).toBeCloseTo(700 * 0.7 + 500 * 0.4, 9);
  expect(many.total).toBeCloseTo(one.total, 9);
  expect(split.total).toBeCloseTo(one.total, 9);
});
