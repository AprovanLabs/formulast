import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('agrees in all three directions', () => {
  const a = run(formula, { size: 3, ratio: 1.4, shape: 'classic' });
  const b = run(formula, { distance: a.distanceOut, ratio: 1.4, shape: 'classic' });
  const c = run(formula, { distance: a.distanceOut, size: 3, shape: 'classic' });
  expect(b.diagonalOut).toBeCloseTo(3, 9);
  expect(c.ratioOut).toBeCloseTo(1.4, 9);
  expect(a.widthOut).toBeCloseTo(2.4, 9);
});

it('leads with width when solving for a width', () => {
  const r = run(formula, { units: 'us', distance: 10, ratio: 2, measured: 'width' });
  expect(r.solved).toBe('widthOut');
  expect(r.widthOut).toBe(5);
  expect(r.diagonalInches).toBeCloseTo(r.diagonalOut * 12, 9);
});
