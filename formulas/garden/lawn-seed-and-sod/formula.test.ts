import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('raises seed for purity and germination', () => {
  const r = run(formula, {
    units: 'us',
    lawn: 3000,
    grass: 'bluegrass',
    purity: 98,
    germination: 85,
  });
  expect(r.seed).toBeCloseTo(7.5 / (0.98 * 0.85));
});

it('agrees across unit systems', () => {
  const a = run(formula, { lawn: 92.90304, grass: 'zoysia' });
  const b = run(formula, { units: 'us', lawn: 1000, grass: 'zoysia' });
  expect(a.seed).toBeCloseTo(b.seed * 0.45359237);
});

it('keeps rolls and pallets consistent', () => {
  const r = run(formula, { method: 'sod', lawn: 80, extra: 10 });
  expect(r).toMatchObject({ rolls: 88, pallets: 2, split: '1 pallet + 38 rolls' });
  const exact = run(formula, { method: 'sod', lawn: 100, extra: 0 });
  expect(exact).toMatchObject({ rolls: 100, pallets: 2, split: '2 pallets' });
  expect(run(formula, { method: 'sod', lawn: 5, rollSize: 5, extra: 0 }).split).toBe('1 roll');
});
