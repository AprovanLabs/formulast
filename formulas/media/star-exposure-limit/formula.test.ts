import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('applies the full NPF rule', () => {
  const r = run(formula, {
    focalLength: 12,
    aperture: 2,
    sensor: 'mft',
    megapixels: 20,
    rule: 'full',
  });
  expect(r.npf).toBeCloseTo(13.490164, 5);
  expect(r.rule500).toBeCloseTo(20.833333, 5);
});

it('treats southern declinations like northern ones', () => {
  const at = (declination: number) =>
    run(formula, { focalLength: 24, rule: 'full', declination }).npf;
  expect(at(-60)).toBeCloseTo(at(60), 9);
  expect(at(60)).toBeCloseTo(2 * at(0), 9);
});
