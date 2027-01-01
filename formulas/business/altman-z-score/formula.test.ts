import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = {
  currentAssets: 0,
  currentLiabilities: 0,
  assets: 1000,
  liabilities: 500,
  retained: 0,
};

it('places scores in zones on either side of each boundary', () => {
  const cases: [string, number, number, number][] = [
    ['public', 3.3, 1.81, 2.99],
    ['private', 3.107, 1.23, 2.9],
    ['general', 6.72, 1.1, 2.6],
  ];
  for (const [model, w, low, high] of cases) {
    const rest = run(formula, { ...base, model, ebit: 0, marketValue: 0, sales: 0 }).score;
    const zone = (z: number) =>
      run(formula, {
        ...base,
        model,
        ebit: ((z - rest) / w) * 1000,
        marketValue: 0,
        sales: 0,
      }).zone;
    expect(zone(low - 0.01)).toBe('distress');
    expect(zone(low + 0.01)).toBe('gray');
    expect(zone(high - 0.01)).toBe('gray');
    expect(zone(high + 0.01)).toBe('safe');
  }
});

it('accepts negative book equity', () => {
  const r = run(formula, { ...base, model: 'general', liabilities: 2000, ebit: 0 });
  expect(r.equity).toBe(-1000);
  expect(r.score).toBeCloseTo(-0.525, 10);
});

it('refuses current liabilities above the total', () =>
  expect(
    refusal(formula, { ...base, model: 'general', currentLiabilities: 600, ebit: 0 }),
  ).toContain('total liabilities'));
