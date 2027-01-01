import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('adds the parts up to actual minus standard cost', () => {
  for (const used of [0, 900, 1000, 1300])
    for (const paid of [0, 4.5, 5, 6.2]) {
      const r = run(formula, {
        produced: 500,
        materialQty: 2,
        materialPrice: 5,
        materialUsed: used,
        materialPaid: paid,
        laborHours: 0.4,
        laborRate: 30,
        hoursWorked: 210,
        ratePaid: 28,
      });
      expect(r.total).toBeCloseTo(r.actualCost - r.standardCost, 6);
      expect(r.breakdown).toHaveLength(4);
    }
});

it('ignores inputs outside the chosen scope', () => {
  const r = run(formula, {
    scope: 'labor',
    produced: 10,
    materialQty: 99,
    laborHours: 1,
    laborRate: 20,
    hoursWorked: 10,
    ratePaid: 22,
  });
  expect(r.total).toBe(20);
  expect(r.priceVariance).toBeNull();
});

it('asks for missing inputs', () =>
  expect(refusal(formula, { scope: 'materials', produced: 5 })).toContain('standard material'));
