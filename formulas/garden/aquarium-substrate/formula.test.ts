import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('agrees across unit systems', () => {
  const a = run(formula, { length: 91.44, width: 45.72, depth: 5.08, material: 'porous' });
  const b = run(formula, { units: 'us', length: 36, width: 18, depth: 2, material: 'porous' });
  expect(b.weight).toBeCloseTo(60);
  expect(a.weight).toBeCloseTo(60 * 0.45359237);
  expect(a.liters).toBeCloseTo(b.liters);
});

it('uses a custom density in US units', () => {
  const r = run(formula, {
    units: 'us',
    length: 36,
    width: 18,
    material: 'custom',
    density: 80,
  });
  expect(r.weight).toBeCloseTo(60);
  expect(refusal(formula, { length: 60, width: 30, material: 'custom' })).toContain('density');
});
