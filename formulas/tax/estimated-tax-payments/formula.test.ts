import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('reaches the full amount without overpaying', () => {
  for (const paid of [0, 1500, 5000, 9000, 12000])
    for (const next of [1, 2, 3, 4]) {
      const r = run(formula, { expected: 20000, prior: 10000, paid, next });
      const end = r.schedule[r.schedule.length - 1].cumulative;
      expect(end).toBeCloseTo(Math.max(paid, 10000), 6);
      expect(r.schedule[0].cumulative).toBeGreaterThanOrEqual(2500 * next - 1e-6);
    }
});

it('follows Worksheet 2-12 when ahead of schedule', () => {
  // Line 2 = 5,000, line 3 = 6,000, line 4 = 0, line 7 = (10,000 − 6,000) ÷ 2.
  const r = run(formula, { expected: 20000, prior: 10000, paid: 6000, next: 2 });
  expect(r.nextPayment).toBe(0);
  expect(r.later).toBe(2000);
});
