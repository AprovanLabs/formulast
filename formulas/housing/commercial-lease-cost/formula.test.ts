import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('carries free months into later years', () => {
  const r = run(formula, {
    area: 1000,
    rent: 12,
    years: 3,
    escalate: 0,
    free: 15,
    opex: 6,
    opexGrowth: 0,
  });
  expect(r.schedule.map((y: any) => y.baseRent)).toEqual([0, 9000, 12000]);
  expect(r.passThrough).toBe(18000);
});

it('treats monthly and yearly quotes alike', () => {
  const y = run(formula, { area: 500, rent: 36, opex: 12, escalation: 'fixed', stepUp: 3 });
  const m = run(formula, {
    area: 500,
    rent: 3,
    opex: 1,
    escalation: 'fixed',
    stepUp: 0.25,
    quoted: 'month',
  });
  expect(m.total).toBeCloseTo(y.total, 6);
  // 36 + 39 + 42 + 45 + 48 = 210 per unit.
  expect(y.base).toBeCloseTo(210 * 500, 6);
});
