import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('prefers avalanche when the largest debt is the costliest', () => {
  const r = run(formula, {
    debts: [
      { name: 'A', balance: 8000, rate: 25, minimum: 250 },
      { name: 'B', balance: 2000, rate: 5, minimum: 50 },
    ],
    extra: 400,
  });
  expect(r.saved).toBeGreaterThan(0);
  expect(r.path.at(-1)).toMatchObject({ avalanche: 0, snowball: 0 });
  const total = r.order.reduce((t: number, d: any) => t + d.avalancheCost, 0);
  expect(total).toBeCloseTo(r.avalancheInterest, 6);
});
