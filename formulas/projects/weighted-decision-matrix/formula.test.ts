import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const grid = (rows: number[][]) => ({
  columns: rows[0].map((_, j) => `c${j}`),
  labels: rows.map((_, i) => `o${i}`),
  rows,
});
const crit = (w: number[], lower: number[] = []) =>
  w.map((weight, j) => ({
    criterion: `c${j}`,
    weight,
    direction: lower.includes(j) ? 'lower' : 'higher',
  }));

describe('weighted decision matrix', () => {
  it('matches criteria by name regardless of order or case', () => {
    const o = run(formula, {
      scores: grid([
        [1, 5],
        [3, 2],
      ]),
      criteria: [
        { criterion: 'C1', weight: 1 },
        { criterion: ' c0 ', weight: 3 },
      ],
    });
    expect(o.winner).toBe('o1');
    expect(o.topScore).toBeCloseTo(75);
  });

  it('handles names that look like object keys', () => {
    const o = run(formula, {
      scores: {
        columns: ['__proto__', 'constructor'],
        labels: ['toString', 'valueOf'],
        rows: [
          [1, 2],
          [3, 4],
        ],
      },
      criteria: [
        { criterion: '__proto__', weight: 1 },
        { criterion: 'constructor', weight: 1 },
      ],
    });
    expect(o.winner).toBe('valueOf');
    expect(o.smallestShift).toBeNull();
  });

  it('scores a constant criterion equally and shares ranks', () => {
    const o = run(formula, { scores: grid([[4], [4], [4]]), criteria: crit([1]) });
    expect(o.winner).toBe('Tie among 3 options');
    expect(o.ranking.map((r: any) => r.rank)).toEqual([1, 1, 1]);
    expect(o.stability).toEqual([]);
  });

  it('skips limits when one criterion holds all the weight', () => {
    const o = run(formula, {
      scores: grid([
        [1, 2],
        [2, 1],
      ]),
      criteria: crit([5, 0]),
    });
    expect(o.stability[0].lower).toBeNull();
    expect(o.robustness).toContain('all the weight');
  });

  it('finds limits that hold up when recomputed', () => {
    const rnd = seeded(7);
    for (let t = 0; t < 60; t++) {
      const rows = Array.from({ length: 4 }, () => [0, 1, 2].map(() => 1 + Math.floor(rnd() * 20)));
      const w = [1, 2, 3].map(() => 1 + Math.floor(rnd() * 9));
      const scaling = t % 2 ? 'ratio' : 'range';
      const o = run(formula, { scores: grid(rows), criteria: crit(w, [1]), scaling });
      const total = w[0] + w[1] + w[2];
      const win = o.ranking[0].option;
      const lead = (j: number, share: number) => {
        const rest = total - w[j];
        const w2 = w.map((x, k) => (k === j ? share : ((1 - share) * x) / rest));
        const r = run(formula, { scores: grid(rows), criteria: crit(w2, [1]), scaling }).ranking;
        const mine = r.find((x: any) => x.option === win).score;
        return mine - Math.max(...r.filter((x: any) => x.option !== win).map((x: any) => x.score));
      };
      o.stability.forEach((s: any, j: number) => {
        if (s.lower === null) expect(lead(j, 0)).toBeGreaterThan(-1e-6);
        else {
          expect(Math.abs(lead(j, s.lower / 100))).toBeLessThan(1e-6);
          expect(lead(j, 0)).toBeLessThan(0);
        }
        if (s.upper === null) expect(lead(j, 1)).toBeGreaterThan(-1e-6);
        else {
          expect(Math.abs(lead(j, s.upper / 100))).toBeLessThan(1e-6);
          expect(lead(j, 1)).toBeLessThan(0);
        }
      });
    }
  });

  it('refuses bad input', () => {
    const g = grid([
      [0, 1],
      [2, 3],
    ]);
    expect(refusal(formula, { scores: g, criteria: crit([0, 0]) })).toContain('above zero');
    expect(refusal(formula, { scores: g, criteria: crit([1, 1, 1]) })).toContain('not a column');
    expect(
      refusal(formula, { scores: g, criteria: crit([1, 1], [0]), scaling: 'ratio' }),
    ).toContain('above zero');
    expect(
      refusal(formula, { scores: { ...g, labels: ['a', 'A'] }, criteria: crit([1, 1]) }),
    ).toContain('used twice');
    expect(
      refusal(formula, { scores: { ...g, labels: ['', 'A'] }, criteria: crit([1, 1]) }),
    ).toContain('name');
  });
});
