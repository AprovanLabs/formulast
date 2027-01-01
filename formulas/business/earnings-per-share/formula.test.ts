import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('finds the lowest EPS over every subset of convertibles', () => {
  const convertibles = [
    { count: 400, addBack: 900 },
    { count: 1000, addBack: 500 },
    { count: 300, addBack: 700 },
    { count: 800, addBack: 1500 },
    { count: 200, addBack: 0 },
  ];
  for (const netIncome of [500, 3000, 8000, 20000]) {
    let best = Infinity;
    for (let mask = 0; mask < 32; mask++) {
      let e = netIncome;
      let s = 2000;
      convertibles.forEach((c, i) => {
        if (mask & (1 << i)) {
          e += c.addBack;
          s += c.count;
        }
      });
      best = Math.min(best, e / s);
    }
    expect(run(formula, { netIncome, shares: 2000, convertibles }).diluted).toBeCloseTo(best, 10);
  }
});

it('counts restricted units in full and ignores options at the money', () => {
  const r = run(formula, {
    netIncome: 1000,
    shares: 100,
    price: 10,
    options: [
      { count: 25, strike: 0 },
      { count: 50, strike: 10 },
    ],
  });
  expect(r.fromOptions).toBe(25);
  expect(r.diluted).toBe(8);
});

it('needs a price for options', () =>
  expect(
    refusal(formula, { netIncome: 1, shares: 1, options: [{ count: 1, strike: 1 }] }),
  ).toContain('market price'));
