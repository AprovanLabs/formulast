import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { costOf, type Problem, solveTour } from './tour';

// [minutes, finish, shortest total] found by trying every order in Python.
const CASES: [number[][], string, number][] = [
  [
    [
      [0, 17, 48, 23, 51, 45, 54, 48],
      [42, 0, 60, 34, 2, 54, 30, 50],
      [16, 42, 0, 4, 58, 11, 8, 24],
      [31, 56, 16, 0, 25, 35, 7, 37],
      [16, 1, 47, 14, 0, 27, 18, 12],
      [59, 56, 50, 25, 11, 0, 49, 52],
      [5, 9, 40, 40, 29, 9, 0, 9],
      [1, 56, 1, 14, 50, 14, 11, 0],
    ],
    'round',
    80,
  ],
  [
    [
      [0, 19, 21, 13, 35],
      [57, 0, 44, 41, 14],
      [12, 45, 0, 13, 58],
      [25, 20, 2, 0, 24],
      [27, 11, 60, 10, 0],
    ],
    'fixed',
    68,
  ],
  [
    [
      [0, 5, 22, 20, 53, 39],
      [38, 0, 1, 39, 44, 46],
      [22, 5, 0, 20, 23, 53],
      [20, 31, 45, 0, 21, 12],
      [31, 31, 46, 12, 0, 4],
      [17, 2, 48, 23, 55, 0],
    ],
    'open',
    48,
  ],
  [
    [
      [0, 2, 36, 51, 27, 24, 25],
      [38, 0, 54, 1, 29, 3, 46],
      [12, 40, 0, 13, 8, 49, 16],
      [60, 53, 30, 0, 23, 33, 23],
      [58, 34, 17, 50, 0, 30, 7],
      [38, 48, 50, 52, 24, 0, 56],
      [19, 3, 28, 6, 14, 22, 0],
    ],
    'round',
    84,
  ],
  [
    [
      [0, 40, 24, 59, 10, 22, 18, 60],
      [45, 0, 35, 6, 20, 44, 21, 20],
      [12, 52, 0, 6, 41, 10, 47, 45],
      [20, 31, 11, 0, 47, 4, 6, 39],
      [35, 60, 26, 3, 0, 16, 48, 39],
      [23, 53, 17, 30, 42, 0, 27, 10],
      [4, 59, 41, 3, 52, 32, 0, 22],
      [54, 14, 9, 47, 37, 9, 41, 0],
    ],
    'fixed',
    118,
  ],
  [
    [
      [0, 7, 11, 28, 24, 10, 4],
      [55, 0, 27, 19, 10, 30, 60],
      [40, 55, 0, 11, 34, 30, 32],
      [45, 47, 21, 0, 31, 18, 19],
      [31, 26, 58, 10, 0, 8, 25],
      [53, 35, 12, 41, 60, 0, 32],
      [56, 22, 12, 6, 32, 18, 0],
    ],
    'open',
    67,
  ],
  [
    [
      [0, 51, 36, 56, 33, 24, 5, 51],
      [51, 0, 50, 23, 45, 38, 43, 3],
      [49, 20, 0, 24, 36, 46, 43, 18],
      [54, 32, 17, 0, 50, 45, 46, 19],
      [22, 42, 12, 38, 0, 55, 1, 31],
      [36, 50, 17, 21, 43, 0, 18, 30],
      [19, 53, 33, 42, 44, 52, 0, 23],
      [23, 18, 42, 23, 48, 54, 27, 0],
    ],
    'round',
    153,
  ],
  [
    [
      [0, 60, 54, 12, 56, 56],
      [45, 0, 29, 24, 22, 34],
      [10, 34, 0, 11, 13, 54],
      [24, 60, 55, 0, 31, 19],
      [45, 6, 47, 43, 0, 47],
      [27, 11, 40, 50, 60, 0],
    ],
    'fixed',
    116,
  ],
  [
    [
      [0, 34, 43, 60, 27, 20, 40, 36],
      [50, 0, 56, 41, 18, 47, 2, 13],
      [11, 38, 0, 29, 40, 42, 12, 15],
      [49, 44, 12, 0, 41, 46, 3, 31],
      [15, 11, 4, 58, 0, 9, 8, 21],
      [12, 31, 13, 36, 3, 0, 27, 30],
      [23, 25, 43, 40, 5, 38, 0, 14],
      [16, 46, 58, 24, 1, 23, 26, 0],
    ],
    'open',
    86,
  ],
  [
    [
      [0, 55, 27, 56, 8, 45],
      [54, 0, 36, 24, 3, 36],
      [40, 20, 0, 7, 19, 35],
      [33, 22, 38, 0, 19, 23],
      [53, 9, 27, 27, 0, 53],
      [37, 42, 35, 24, 30, 0],
    ],
    'round',
    120,
  ],
  [
    [
      [0, 11, 39, 25, 37],
      [31, 0, 13, 9, 39],
      [6, 23, 0, 53, 58],
      [43, 1, 25, 0, 7],
      [21, 37, 59, 40, 0],
    ],
    'fixed',
    78,
  ],
  [
    [
      [0, 10, 21, 41, 57, 58, 37, 25],
      [28, 0, 28, 15, 32, 19, 31, 46],
      [25, 25, 0, 55, 59, 11, 39, 39],
      [17, 48, 20, 0, 32, 17, 27, 2],
      [21, 20, 32, 60, 0, 19, 10, 31],
      [2, 8, 43, 40, 29, 0, 16, 19],
      [3, 51, 9, 53, 26, 1, 0, 31],
      [35, 36, 18, 16, 60, 31, 51, 0],
    ],
    'open',
    95,
  ],
];

const grid = (m: (number | null)[][]) => {
  const names = m.map((_, i) => `s${i}`);
  return { columns: names, labels: names, rows: m };
};
const pts = (...xy: [number, number][]) => xy.map(([x, y], i) => ({ name: `p${i}`, x, y }));

function problem(n: number, seed: number, mode: string, asym: boolean): Problem {
  const r = seeded(seed);
  const xy = Array.from({ length: n + 1 }, () => [r() * 100, r() * 100]);
  const dist = (i: number, j: number) =>
    asym ? 1 + Math.floor(r() * 50) : Math.hypot(xy[i][0] - xy[j][0], xy[i][1] - xy[j][1]);
  const d = new Float64Array(n * n);
  const tail = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) if (i !== j) d[i * n + j] = dist(i, j);
    tail[i] = mode === 'round' ? d[i * n] : mode === 'fixed' ? dist(i, n) : 0;
  }
  return { n, d, tail, round: mode === 'round' };
}

describe('route order', () => {
  it('matches exhaustive search on one-way travel times', () => {
    for (const [m, finish, best] of CASES) {
      const o = run(formula, { source: 'times', times: grid(m), finish });
      expect(o.totalTime).toBe(best);
      expect(o.optimal).toBe(true);
    }
  });

  it('heuristic stays close to the optimum and its bound stays below it', () => {
    for (let seed = 1; seed <= 12; seed++)
      for (const mode of ['round', 'fixed', 'open'])
        for (const asym of [false, true]) {
          const p = problem(9, seed, mode, asym);
          const exact = solveTour(p);
          const h = solveTour(p, 0);
          expect(new Set(h.order).size).toBe(9);
          expect(h.order[0]).toBe(0);
          expect(h.cost).toBeCloseTo(costOf(p, h.order), 9);
          expect(h.cost).toBeGreaterThanOrEqual(exact.cost - 1e-9);
          expect(h.cost).toBeLessThanOrEqual(exact.cost * (asym ? 1.25 : 1.05));
          expect(h.bound).toBeLessThanOrEqual(exact.cost + 1e-6);
          if (h.optimal) expect(h.cost).toBeCloseTo(exact.cost, 6);
        }
  });

  it('honors a chosen start and end', () => {
    const points = pts([0, 0], [3, 0], [1, 0], [2, 0]);
    const o = run(formula, { source: 'planar', points, start: 'P1', finish: 'fixed', end: 'p0' });
    expect(o.order).toEqual(['p1', 'p3', 'p2', 'p0']);
    expect(o.totalLength).toBe(3);
  });

  it('handles two stops and stops in the same place', () => {
    expect(run(formula, { source: 'planar', points: pts([0, 0], [3, 4]) }).totalLength).toBe(10);
    const o = run(formula, {
      source: 'planar',
      points: pts([0, 0], [3, 4]),
      finish: 'fixed',
    });
    expect(o.order).toEqual(['p0', 'p1']);
    const same = run(formula, { source: 'planar', points: pts([1, 1], [1, 1], [1, 1]) });
    expect(same.totalLength).toBe(0);
    expect(same.saved).toBeNull();
    expect(same.map).not.toContain('NaN');
    const many = run(formula, {
      source: 'planar',
      points: Array.from({ length: 20 }, (_, i) => ({ name: `q${i}`, x: 5, y: 5 })),
    });
    expect(many.optimal).toBe(true);
  });

  it('fills an empty travel time from the other direction', () => {
    const o = run(formula, {
      source: 'times',
      times: grid([
        [null, 60, 120],
        [null, null, 60],
        [null, null, null],
      ]),
    });
    expect(o.totalTime).toBe(240);
  });

  it('measures one degree along the equator', () => {
    const o = run(formula, {
      finish: 'open',
      places: [
        { name: '__proto__', lat: 0, lon: 179.5 },
        { name: '<constructor>', lat: 0, lon: -179.5 },
      ],
    });
    expect(o.totalDistance).toBeCloseTo(111.19508, 4);
    expect(o.map).toContain('&lt;constructor&gt;');
  });

  it('reports a bound on large routes', () => {
    const o = run(formula, formula.spec.probes![0] as any);
    expect(o.optimal).toBe(false);
    expect(o.gap).toBeLessThan(10);
  });

  it('refuses bad input', () => {
    const points = pts([0, 0], [1, 1], [2, 2]);
    expect(refusal(formula, {})).toContain('at least two');
    expect(refusal(formula, { source: 'times' })).toContain('at least two');
    expect(refusal(formula, { source: 'planar', points, start: 'zz' })).toContain('No stop');
    expect(
      refusal(formula, { source: 'planar', points: [...points, { name: 'p0', x: 1, y: 2 }] }),
    ).toContain('Two stops');
    expect(
      refusal(formula, {
        source: 'times',
        times: grid([
          [0, null],
          [null, 0],
        ]),
      }),
    ).toContain('travel time from s0 to s1');
    expect(
      refusal(formula, {
        source: 'times',
        times: {
          columns: ['a', 'b'],
          labels: ['b', 'a'],
          rows: [
            [0, 1],
            [1, 0],
          ],
        },
      }),
    ).toContain('same order');
  });
});
