import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import { type Kind, type Leg, payoff, profile, value } from './pricing';

const near = (a: number, b: number, tol = 1e-8) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(a), Math.abs(b)));
const leg = (kind: Kind, n: number, strike: number | null = null, price: number | null = null) => ({
  kind,
  side: n > 0 ? ('buy' as const) : ('sell' as const),
  contracts: Math.abs(n),
  strike,
  price,
});
const go = (legs: ReturnType<typeof leg>[], more = {}) =>
  run(formula, { spot: 100, legs, ...more });

it('keeps put-call parity', () => {
  const m = { t: 0.7, vol: 0.4, r: 0.05, q: 0.02 };
  for (const k of [50, 100, 160])
    near(
      value('call', 100, k, m) - value('put', 100, k, m),
      100 * Math.exp(-0.02 * 0.7) - k * Math.exp(-0.05 * 0.7),
    );
});

it('reports unlimited sides as text and as null', () => {
  const s = go([leg('stock', -1)]);
  expect(s.maxLoss).toBe('Unlimited');
  expect(s.limits).toMatchObject({ maxLoss: null, unlimitedLoss: true, maxProfit: 10000 });
  const c = go([leg('call', 1, 100, 5)]);
  expect(c.limits).toMatchObject({ maxProfit: null, unlimitedProfit: true, maxLoss: 500 });
  // A short put can lose only down to zero.
  expect(go([leg('put', -1, 100, 5)]).limits).toMatchObject({ maxLoss: 9500 });
});

it('handles offsetting and free legs', () => {
  const flat = go([leg('call', 1, 100, 5), leg('call', -1, 100, 5)]);
  expect([flat.maxProfit, flat.maxLoss, flat.winChance]).toEqual(['None', 'None', 0]);
  expect(flat.breakevens).toEqual([]);
  const free = go([leg('call', 1, 100, 0)]);
  expect(free.maxLoss).toBe('None');
  expect(free.breakevens).toEqual([100]);
  const sure = go([leg('call', 1, 100, 1), leg('call', -1, 100, 2)]);
  near(sure.winChance, 100);
  const touch = go([leg('call', 1, 90, 6), leg('call', -2, 100, 1), leg('call', 1, 110, 6)]);
  expect(touch.maxProfit).toBe('None');
  expect(touch.breakevens).toEqual([100]);
});

it('caps the evaluation date at expiry and prices at zero', () => {
  const o = go([leg('put', 1, 100, 4)], { elapsed: 500, scenario: 0 });
  near(o.earlyProfit, 9600);
  near(o.expiryProfit, 9600);
  expect(go([leg('put', 1, 100, 4)], { scenario: 0 }).earlyProfit).toBeGreaterThan(9000);
});

it('survives extreme inputs', () => {
  const o = go([leg('call', 1, 1e7), leg('put', -1, 0.01)], { days: 3650, volatility: 500 });
  expect(Number.isFinite(o.delta)).toBe(true);
  const q = go([leg('call', 1)], { days: 0.1, volatility: 1, shift: -400 });
  expect(q.scenarios.columns).toHaveLength(2);
});

it('agrees with a brute-force scan on random mixes', () => {
  const r = seeded(9);
  const kinds: Kind[] = ['call', 'put', 'stock'];
  for (let c = 0; c < 200; c++) {
    const legs: Leg[] = Array.from({ length: 1 + Math.floor(r() * 5) }, () => ({
      kind: kinds[Math.floor(r() * 3)],
      n: (Math.floor(r() * 3) + 1) * (r() < 0.5 ? -1 : 1),
      k: 10 * (1 + Math.floor(r() * 9)),
      cost: Math.floor(r() * 20),
    }));
    const p = profile(legs, 0);
    let [hi, lo] = [-Infinity, Infinity];
    for (let s = 0; s <= 100; s += 0.5) {
      const v = payoff(legs, s + 0.25, 0);
      expect(p.winning.some(([a, b]) => s + 0.25 > a && s + 0.25 < b)).toBe(v > 0);
      hi = Math.max(hi, payoff(legs, s, 0));
      lo = Math.min(lo, payoff(legs, s, 0));
    }
    const far = payoff(legs, 1e6, 0) - payoff(legs, 100, 0);
    expect(p.winning.some(([a, b]) => a < 1e6 && b >= 1e6)).toBe(payoff(legs, 1e6, 0) > 0);
    if (far > 0) expect(p.maxProfit).toBeNull();
    else near(p.maxProfit!, Math.max(0, hi));
    if (far < 0) expect(p.maxLoss).toBeNull();
    else near(p.maxLoss!, Math.max(0, -lo));
    for (const b of p.breakevens) near(payoff(legs, b, 0), 0);
  }
});

it('refuses free stock', () => {
  expect(refusal(formula, { spot: 10, legs: [leg('stock', 1, null, 0)] })).toContain('above zero');
});
