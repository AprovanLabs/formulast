import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import {
  along,
  certified,
  dot,
  forTarget,
  greedy,
  type Problem,
  quad,
  tangency,
  trace,
} from './optimize';

const near = (a: number, b: number, tol = 1e-6) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(a), Math.abs(b)));
const grid = (columns: string[], rows: number[][]) => ({ columns, rows });
const two = grid(
  ['A', 'B'],
  [
    [10, 2],
    [-4, 6],
    [14, 1],
    [4, 5],
    [8, 3],
  ],
);
const base = { history: two, frequency: 'annually' as const, riskFree: 1 };

it('matches the closed form for two assets', () => {
  const o = run(formula, base);
  const [[a, c], [, b]] = o.covariance.rows;
  const w = (b - c) / (a + b - 2 * c);
  near(o.weights[0].safest, w * 100);
  const [x, y] = o.weights.map((r: any) => r.ownReturn - 1);
  const u = b * x - c * y;
  const v = a * y - c * x;
  near(o.weights[0].weight, (u / (u + v)) * 100);
  near(
    o.weights.reduce((t: number, r: any) => t + r.risk!, 0),
    100,
  );
  expect(o.optimal).toBe(true);
});

it('does not depend on the scale of returns', () => {
  const o = run(formula, base);
  const s = run(formula, {
    ...base,
    riskFree: 0.01,
    history: grid(
      two.columns,
      two.rows.map((r) => r.map((v) => v / 100)),
    ),
  });
  near(s.sharpe!, o.sharpe!);
  near(s.weights[0].weight, o.weights[0].weight);
});

it('is long-only by default and shorts when allowed', () => {
  const h = grid(
    ['Good', 'Bad'],
    [
      [10, 6],
      [-2, -5],
      [12, 9],
      [6, 1],
    ],
  );
  const o = run(formula, { ...base, history: h });
  expect(o.weights.every((r: any) => r.weight >= 0)).toBe(true);
  const s = run(formula, { ...base, history: h, shorting: true, shortLimit: 50, cap: 150 });
  expect(s.weights[1].weight).toBeLessThan(0);
});

it('handles identical, collinear, and constant assets', () => {
  const col = [5, -3, 8, 1, 6];
  const cases = [
    col.map((v) => [v, v]),
    col.map((v) => [v, 2 * v + 1]),
    col.map((v) => [v, 0.5]),
    col.map((v) => [v, 3]),
    col.map((v) => [v, 10 - v]),
    col.map((v) => [v, 4 - v]),
    col.map((v, i) => [v, [1, 7, 2, 9, 0][i], v + [1, 7, 2, 9, 0][i]]),
  ];
  for (const rows of cases)
    for (const shorting of [false, true]) {
      const o = run(formula, {
        ...base,
        shorting,
        history: grid(
          rows[0].map((_, i) => `X${i}`),
          rows,
        ),
      });
      expect(o.optimal).toBe(true);
    }
});

it('reports an unbounded Sharpe ratio as blank', () => {
  const o = run(formula, {
    ...base,
    history: grid(
      ['Cash', 'Stock'],
      [
        [3, 10],
        [3, -6],
        [3, 5],
      ],
    ),
  });
  expect(o.sharpe).toBeNull();
  expect(o.volatility).toBe(0);
  expect(o.note).toContain('unbounded');
  expect(o.correlation.rows[0][1]).toBeNull();
});

it('keeps the less risky of tied top returns', () => {
  const o = run(formula, {
    ...base,
    goal: 'target',
    target: 5,
    history: grid(
      ['Wild', 'Calm', 'Low'],
      [
        [15, 6, 0],
        [-5, 4, 2],
        [5, 5, 1],
        [5, 5, 1],
      ],
    ),
  });
  near(o.weights[1].weight, 100);
});

it('fixes weights when caps leave one mix', () => {
  const o = run(formula, { ...base, cap: 50 });
  near(o.weights[0].weight, 50);
  expect(o.frontier).toHaveLength(1);
});

it('accepts odd names and refuses duplicates', () => {
  const o = run(formula, { ...base, history: grid(['__proto__', 'constructor'], two.rows) });
  expect(o.weights[0].asset).toBe('__proto__');
  expect(refusal(formula, { ...base, history: grid(['A', 'a'], two.rows) })).toContain(
    'Two assets',
  );
});

it('refuses impossible requests', () => {
  expect(refusal(formula, { ...base, goal: 'target', target: 0 })).toContain('already returns');
  expect(
    refusal(formula, {
      ...base,
      kind: 'prices',
      history: grid(
        ['A', 'B'],
        [
          [1, 1],
          [2, 2],
          [3, 3],
        ],
      ),
    }),
  ).toContain('four rows');
  expect(
    refusal(formula, {
      ...base,
      kind: 'prices',
      history: grid(
        ['A', 'B'],
        [
          [1, 1],
          [20, 2],
          [3, 3],
          [4, 4],
        ],
      ),
    }),
  ).toContain('1000%');
});

it('traces certified frontiers on random and singular problems', () => {
  const r = seeded(5);
  for (let c = 0; c < 300; c++) {
    const n = 2 + Math.floor(r() * 7);
    const k = c % 3 === 0 ? 2 : n + 3;
    const X = Array.from({ length: k }, () => Array.from({ length: n }, () => r() - 0.5));
    const m = X[0].map((_, j) => X.reduce((t, x) => t + x[j], 0) / k);
    const raw = m.map((_, i) =>
      m.map((_, j) => X.reduce((t, x) => t + (x[i] - m[i]) * (x[j] - m[j]), 0)),
    );
    const s = Math.max(...raw.map((row, i) => row[i]));
    const h = raw.map((row) => row.map((v) => v / s));
    const mu = m.map(() => (c % 4 === 0 ? Math.floor(r() * 3) / 2 : r() * 2 - 1));
    const P: Problem = {
      h,
      mu,
      lo: c % 2 ? 0 : -0.5,
      hi: c % 5 ? 1 : 0.5,
      left: 600,
      failed: false,
    };
    const path = trace(P);
    expect(P.failed).toBe(false);
    for (const p of path.pieces) {
      const lam = (p.l0 + p.l1) / 2;
      expect(certified(P, { w: along(p, lam), lam })).toBe(true);
    }
    near(dot(mu, path.end), dot(mu, greedy(P)));
    const rf = -0.3;
    if (quad(h, path.start) < 1e-10 || dot(mu, path.end) <= rf) continue;
    const sh = (w: number[]) => (dot(mu, w) - rf) / Math.sqrt(quad(h, w));
    const best = sh(tangency(P, path, rf).w);
    const [a, b] = [dot(mu, path.start), dot(mu, path.end)];
    for (let i = 0; i <= 50; i++)
      expect(sh(forTarget(P, path, a + ((b - a) * i) / 50).w)).toBeLessThanOrEqual(
        best + 1e-6 * (1 + best),
      );
  }
});
