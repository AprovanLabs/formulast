import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('reproduces Glickman’s worked example', () => {
  const r = run(formula, {
    rating: 1500,
    deviation: 200,
    volatility: 0.06,
    tau: 0.5,
    games: [
      { opponent: 1400, opponentDeviation: 30, result: 'win' },
      { opponent: 1550, opponentDeviation: 100, result: 'loss' },
      { opponent: 1700, opponentDeviation: 300, result: 'loss' },
    ],
  });
  expect(Math.abs(r.newRating - 1464.06)).toBeLessThan(0.02);
  expect(Math.abs(r.newDeviation - 151.52)).toBeLessThan(0.01);
  expect(Math.abs(r.newVolatility - 0.05999)).toBeLessThan(0.00001);
  expect(r.high - r.low).toBeCloseTo(4 * r.newDeviation, 8);
});

it('matches an independent bisection solve on both branches', () => {
  const upsets = run(formula, {
    rating: 1800,
    deviation: 60,
    tau: 1,
    games: Array.from({ length: 4 }, () => ({
      opponent: 2000,
      opponentDeviation: 60,
      result: 'win',
    })),
  });
  expect(upsets.newRating).toBeCloseTo(1858.3371, 3);
  expect(upsets.newVolatility).toBeCloseTo(0.0603733, 6);
  const usual = run(formula, {
    rating: 1500,
    deviation: 200,
    tau: 0.8,
    games: [
      { opponent: 1400, opponentDeviation: 30, result: 'win' },
      { opponent: 1550, opponentDeviation: 100, result: 'draw' },
      { opponent: 1700, opponentDeviation: 300, result: 'win' },
    ],
  });
  expect(usual.newRating).toBeCloseTo(1622.7408, 3);
  expect(usual.newDeviation).toBeCloseTo(151.5165, 3);
  expect(usual.newVolatility).toBeCloseTo(0.0599986, 6);
});

it('stays finite at extreme inputs', () => {
  for (const rating of [0, 4000])
    for (const opponent of [0, 4000])
      for (const deviation of [10, 500])
        for (const volatility of [0.001, 0.06, 5])
          for (const tau of [0.2, 1.2])
            for (const result of ['win', 'draw', 'loss'])
              for (const n of [1, 100]) {
                const r = run(formula, {
                  rating,
                  deviation,
                  volatility,
                  tau,
                  games: Array.from({ length: n }, () => ({
                    opponent,
                    opponentDeviation: 10,
                    result,
                  })),
                });
                expect(Number.isFinite(r.newRating + r.newDeviation + r.newVolatility)).toBe(true);
              }
});
