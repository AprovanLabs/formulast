import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('never gives a shorter cold water time for a heavier package', () => {
  let [fast, slow] = [0, 0];
  for (let weight = 0.25; weight <= 10; weight += 0.25) {
    const r = run(formula, { units: 'us', weight });
    expect(r.coldWaterMinHours).toBeGreaterThanOrEqual(fast);
    expect(r.coldWaterHours).toBeGreaterThanOrEqual(slow);
    expect(r.coldWaterHours).toBeGreaterThanOrEqual(r.coldWaterMinHours);
    [fast, slow] = [r.coldWaterMinHours, r.coldWaterHours];
  }
});

it('matches the USDA range for 4 lb', () => {
  expect(run(formula, { units: 'us', weight: 4 }).coldWater).toBe('2 h to 3 h');
});
