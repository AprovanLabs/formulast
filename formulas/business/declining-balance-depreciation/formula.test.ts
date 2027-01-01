import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('writes off exactly the depreciable base', () => {
  for (const switchOver of [true, false])
    for (const life of [1, 3, 5, 10, 39])
      for (const factor of [1, 1.5, 2, 3]) {
        const r = run(formula, { cost: 10000, salvage: 1500, life, factor, switchOver });
        const total = r.schedule.reduce((t: number, y: any) => t + y.expense, 0);
        expect(total).toBeCloseTo(8500, 6);
        for (const y of r.schedule) expect(y.book).toBeGreaterThanOrEqual(1500 - 1e-6);
      }
});
