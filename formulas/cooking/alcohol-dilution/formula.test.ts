import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('conserves alcohol in both directions', () => {
  for (const [strength, target, added] of [
    [100, 50, 0],
    [0, 20, 80],
    [45, 30, 10],
  ]) {
    const r = run(formula, { volume: 100, strength, target, added });
    expect(r.alcohol).toBeCloseTo(strength + (r.toAdd * added) / 100, 6);
  }
});
