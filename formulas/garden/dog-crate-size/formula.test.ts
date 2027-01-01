import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('fits a crate that exactly matches', () => {
  const r = run(formula, { units: 'us', length: 25.7, height: 17, clearance: 4 });
  expect(r.suggested).toBe('30-inch crate');
});

it('says when no standard crate is big enough', () => {
  const r = run(formula, { length: 120, height: 90 });
  expect(r.suggested).toContain('Larger');
  expect(r.listed).toBeNull();
});

it('refuses an elbow above the head', () => {
  expect(refusal(formula, { use: 'air', length: 60, height: 40, elbow: 45, width: 20 })).toContain(
    'elbow',
  );
});
