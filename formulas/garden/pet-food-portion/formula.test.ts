import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('accepts the stated cat limit in both units', () => {
  expect(run(formula, { animal: 'cat', weight: 15 }).factor).toBe(1.2);
  expect(run(formula, { animal: 'cat', units: 'us', weight: 33 }).factor).toBe(1.2);
  expect(refusal(formula, { animal: 'cat', units: 'us', weight: 34 })).toContain('33 lb');
});

it('uses the intact factors', () => {
  expect(run(formula, { weight: 16, dogStage: 'intact' }).calories).toBeCloseTo(70 * 8 * 1.8);
  expect(run(formula, { animal: 'cat', weight: 1, catStage: 'intact' }).calories).toBeCloseTo(98);
});

it('takes treats out of the food portion', () => {
  const r = run(formula, { weight: 16, measure: 'cup', energy: 400, treats: 10, pack: 100 });
  expect(r.perDay * 400 + r.treatCalories).toBeCloseTo(r.calories);
  expect(r.lasts * r.perDay).toBeCloseTo(100);
});
