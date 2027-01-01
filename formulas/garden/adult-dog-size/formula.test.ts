import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('passes the projected curve through the current weight', () => {
  const r = run(formula, { weight: 9, age: 20, size: 'medium' });
  expect(r.curve.find((p: any) => p.weeks === 20).projected).toBeCloseTo(9);
});

it('flags a mismatched class', () => {
  expect(run(formula, { weight: 14, age: 16, size: 'toy' }).note).toContain('medium');
});

it('picks a class that agrees with its own estimate', () => {
  for (let w = 0.5; w < 60; w += 0.7)
    for (const age of [8, 13, 26, 40, 52]) {
      const r = run(formula, { weight: w, age });
      expect(r.note).toBeNull();
    }
});
