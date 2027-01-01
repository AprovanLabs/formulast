import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const lots = [
  { units: 120, cost: 9.5 },
  { units: 80, cost: 11 },
  { units: 200, cost: 10.25 },
  { units: 50, cost: 14 },
];

it('splits goods available between cost of sales and inventory', () => {
  for (let sold = 0; sold <= 450; sold += 15) {
    const r = run(formula, { lots, sold });
    for (const row of r.comparison) expect(row.sold + row.left).toBeCloseTo(r.available, 8);
    const total = (k: string) => r.layers.reduce((t: number, l: any) => t + l[k], 0);
    expect(total('fifoSold')).toBe(sold);
    expect(total('lifoSold')).toBe(sold);
    expect(total('lifoLeft')).toBe(450 - sold);
  }
});

it('handles fractional units without dust', () => {
  const r = run(formula, {
    lots: [
      { units: 0.1, cost: 3 },
      { units: 0.2, cost: 4 },
    ],
    sold: 0.3,
  });
  expect(r.unitsLeft).toBe(0);
  expect(r.ending).toBe(0);
});

it('refuses overselling', () => expect(refusal(formula, { lots, sold: 451 })).toContain('exceed'));
