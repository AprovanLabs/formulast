import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('keeps extents far below the precision of the starting amounts', () => {
  const r = run(formula, {
    k: 1e-40,
    gases: false,
    species: [
      { side: 'reactant', initial: 2 },
      { side: 'product', initial: 0 },
    ],
  });
  expect(r.extent / 2e-40).toBeCloseTo(1, 6);
  expect(r.ice[1].final / 2e-40).toBeCloseTo(1, 6);
  expect(r.direction).toBe('Forward, toward products');
});
