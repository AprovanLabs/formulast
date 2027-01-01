import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('loses two stops per doubling', () => {
  const r = run(formula, { start: 1, end: 4 });
  expect(r.stops).toBe(-4);
  expect(r.level).toBe(6.25);
});

it('finds the distance for a gain', () => {
  expect(run(formula, { find: 'distance', start: 4, target: 2 }).endOut).toBeCloseTo(2, 9);
});
