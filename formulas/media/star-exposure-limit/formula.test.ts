import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { focalLength: 50, pitchFrom: 'known', pitch: 5, allowed: 1 };

it('follows the sky’s 15.04 arcseconds per second', () => {
  const r = run(formula, base);
  expect(r.scale).toBeCloseTo(20.6265, 3);
  expect((r.speed / 60) * r.scale).toBeCloseTo(1296000 / 86164, 6);
  expect(r.limit).toBeCloseTo(1.37134, 4);
});

it('treats southern declinations like northern ones', () => {
  const at = (declination: number) => run(formula, { ...base, declination }).limit;
  expect(at(-60)).toBeCloseTo(at(60), 9);
  expect(at(60)).toBeCloseTo(2 * at(0), 9);
});

it('scales with the allowed trail', () => {
  expect(run(formula, { ...base, allowed: 3 }).limit).toBeCloseTo(3 * run(formula, base).limit, 9);
});
