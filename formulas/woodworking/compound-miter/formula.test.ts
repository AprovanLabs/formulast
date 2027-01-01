import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('matches the published crown molding settings', () => {
  const a = run(formula, {});
  expect(a.miter).toBeCloseTo(31.62, 2);
  expect(a.bevel.toFixed(1)).toBe('33.9');
  const b = run(formula, { profile: 'crown45' });
  expect(b.miter).toBeCloseTo(35.26, 2);
  expect(b.bevel).toBeCloseTo(30, 6);
});

it('reduces to a plain bevel when upright and a plain miter when flat', () => {
  const upright = run(formula, { profile: 'custom', splay: 0 });
  expect(upright.miter).toBe(0);
  expect(upright.bevel).toBeCloseTo(45, 9);
  const flat = run(formula, { profile: 'custom', splay: 90 });
  expect(flat.miter).toBeCloseTo(45, 9);
  expect(flat.bevel).toBe(0);
});

it('agrees whichever way the splay is measured', () => {
  const v = run(formula, { profile: 'custom', splay: 25, corner: 110 });
  const h = run(formula, { profile: 'custom', splay: 65, measuredFrom: 'horizontal', corner: 110 });
  expect(h).toEqual(v);
});
