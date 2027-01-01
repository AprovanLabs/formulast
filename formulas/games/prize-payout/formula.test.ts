import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const prizes = (o: any) => o.schedule.map((r: any) => r.prize);

it('halves each prize at a 50% ratio', () => {
  // 8:4:2:1 of 1500
  expect(prizes(run(formula, { pool: 1500, places: 4, ratio: 50 }))).toEqual([800, 400, 200, 100]);
});

it('lifts low prizes and rescales the rest', () => {
  // Weights 8,4,2,1 over 1500 with floor 150: 1/15 = 100 is lifted, 1350 splits 8:4:2.
  const o = run(formula, { pool: 1500, places: 4, ratio: 50, minimum: 150 });
  expect(prizes(o)).toEqual([771.43, 385.71, 192.86, 150]);
});

it('pays one winner the whole pool', () => {
  expect(run(formula, { pool: 250.5, places: 1 }).first).toBe(250.5);
});

it('splits ties exactly, including leftover cents', () => {
  const o = run(formula, {
    pool: 100,
    places: 1,
    ties: [{ place: 1, finishers: 3 }],
  });
  expect(o.payouts.map((p: any) => p.payout)).toEqual([33.34, 33.33, 33.33]);
  expect(o.note).toContain('evenly');
});

it('rounds a minimum up to the step', () => {
  const o = run(formula, { pool: 100, places: 5, curve: 'linear', minimum: 7, increment: 5 });
  expect(o.last).toBe(10);
});

it('keeps sums exact and ordered across many shapes', () => {
  const curves = ['ratio', 'linear', 'power', 'equal'];
  for (let i = 0; i < 200; i++) {
    const places = 1 + ((i * 37) % 120);
    const increment = [0.01, 0.05, 1, 5][i % 4];
    const pool = Math.round((1000 + i * 913.37) / 5) * 5;
    run(formula, {
      pool,
      places,
      curve: curves[(i >> 2) % 4],
      ratio: 10 + (i % 90),
      exponent: (i % 50) / 10,
      increment,
      minimum: i % 3 ? 0 : Math.floor(pool / places / 2),
      belowMinimum: i % 2 ? 'drop' : 'lift',
      ties: [{ place: 1 + (i % places), finishers: 2 + (i % 5) }],
    });
  }
});

it('ignores ties past the paid places', () => {
  const o = run(formula, { pool: 10, places: 2, ties: [{ place: 3 }] });
  expect(o.paid).toBe(2);
  expect(o.note).toContain('share nothing');
});

it('refuses impossible splits', () => {
  expect(refusal(formula, { pool: 10, places: 2, increment: 20 })).toContain('larger');
  expect(refusal(formula, { pool: 10.001, places: 2 })).toContain('cents');
  expect(refusal(formula, { pool: 1000.5, places: 2, currency: 'JPY' })).toContain('yen');
  expect(refusal(formula, { pool: 10, curve: 'custom', weights: [1, 2] })).toContain('largest');
});
