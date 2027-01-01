import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('reads 50 on flat prices and 0 on only losses', () => {
  expect(run(formula, { prices: [5, 5, 5, 5, 5], period: 3 }).rsi).toBe(50);
  expect(run(formula, { prices: [5, 4, 3, 2, 1], period: 3 }).rsi).toBe(0);
});

it('mirrors when the series is turned upside down', () => {
  const prices = Array.from({ length: 300 }, (_, k) => 100 + 10 * Math.sin(k / 5) + k / 10);
  const a = run(formula, { prices }).rsi;
  const b = run(formula, { prices: prices.map((p) => 300 - p) }).rsi;
  expect(a + b).toBeCloseTo(100, 9);
});

it('forgets its starting point over a long history', () => {
  const prices = Array.from(
    { length: 400 },
    (_, k) => 100 + 8 * Math.sin(k * 1.3) + 5 * Math.cos(k / 7),
  );
  expect(run(formula, { prices: prices.slice(100) }).rsi).toBeCloseTo(
    run(formula, { prices }).rsi,
    5,
  );
});
