import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('matches the published specific gravity table', () => {
  const table: [number, number][] = [
    [30, 1.0226],
    [32, 1.0241],
    [35, 1.0264],
    [37, 1.0279],
    [39, 1.0294],
  ];
  for (const [target, sg] of table)
    expect(Math.abs(run(formula, { volume: 10, target }).toSg - sg)).toBeLessThan(0.00006);
});

it('keeps the daily plan in step with the totals', () => {
  for (const pace of [0.5, 1, 2, 42]) {
    const r = run(formula, { task: 'adjust', volume: 250, current: 40, target: 33, pace });
    expect(r.lowerPlan.length).toBe(r.days);
    let s = 40;
    let added = 0;
    for (const d of r.lowerPlan) {
      s *= 1 - d.replace / 250;
      added += d.add;
      expect(s).toBeCloseTo(d.after, 6);
      expect((40 * 250) / (250 + added)).toBeCloseTo(d.after, 6);
    }
    expect(s).toBeCloseTo(33, 6);
    expect(added).toBeCloseTo(r.topUp ?? 0, 6);
  }
});

it('needs nothing when already on target', () => {
  const r = run(formula, { task: 'adjust', volume: 100, current: 35 });
  expect(r.salt).toBeNull();
  expect(r.swap).toBeNull();
});
