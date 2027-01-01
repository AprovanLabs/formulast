import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('leaves out standardized alpha when two items are perfectly opposed', () => {
  const r = run(formula, { data: '1 10\n2 8\n3 6' });
  expect(r.alpha).toBeCloseTo(-8, 10);
  expect(r.reading).toContain('Negative');
  expect(r.averageR).toBeCloseTo(-1, 10);
  expect(r.standardized).toBeNull();
  expect(r.items[0].correlation).toBeCloseTo(-1, 10);
});

it('leaves out standardized alpha when three standardized items cancel', () => {
  const r = run(formula, { data: '2 0 5\n1 6 0\n0 3 10' });
  expect(r.alpha).toBeCloseTo(-2.875, 10);
  expect(r.averageR).toBeCloseTo(-0.5, 10);
  expect(r.standardized).toBeNull();
});

it('still gives a negative standardized alpha when the items only partly cancel', () => {
  const r = run(formula, { data: '1 6\n2 12\n3 0\n4 3\n5 -3' });
  expect(r.averageR).toBeCloseTo(-0.7397954429, 9);
  expect(r.standardized).toBeCloseTo(-5.686260464, 8);
});
