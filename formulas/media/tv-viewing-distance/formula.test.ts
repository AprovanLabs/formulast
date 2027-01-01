import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('agrees with the RTINGS table for a 65-inch TV', () => {
  const r = run(formula, { diagonal: 65 });
  [2.69, 1.98, 1.2].forEach((m, i) => {
    expect(Math.abs(r.range[i].seat - m)).toBeLessThan(0.006);
  });
});

it('round-trips between size and distance', () => {
  for (const units of ['metric', 'us']) {
    const a = run(formula, { units, diagonal: 77, view: 'immersive', shape: 'classic' });
    const b = run(formula, {
      units,
      find: 'size',
      distance: a.distanceOut,
      view: 'immersive',
      shape: 'classic',
    });
    expect(b.diagonalOut).toBeCloseTo(77, 9);
  }
});
