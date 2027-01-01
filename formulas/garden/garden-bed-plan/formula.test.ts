import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import { CATALOG, catalog, rateFor, spots, tally } from './bed';
import formula from './formula';

const grid = (rows: (string | null)[][]) => ({
  columns: rows[0].map((_, i) => String(i + 1)),
  rows,
});

describe('garden bed', () => {
  it('follows the published spacing rule', () => {
    expect([12, 6, 4, 3].map(rateFor)).toEqual([1, 4, 9, 16]);
    expect(rateFor(5)).toBe(4);
    expect(rateFor(24)).toBe(0.25);
  });

  it('gives every built-in crop its own mark and finds plurals', () => {
    expect(new Set(CATALOG.map((c) => c.mark)).size).toBe(CATALOG.length);
    const { find } = catalog([]);
    expect(find('Tomatoes')?.name).toBe('Tomato');
    expect(find(' radishes ')?.name).toBe('Radish');
    expect(find('strawberries')?.name).toBe('Strawberry');
    expect(find('beans')?.name).toBe('Bush bean');
    expect(find('toString')).toBeUndefined();
  });

  it('accepts an empty bed', () => {
    const o = run(formula, { bed: grid([[null, '']]) });
    expect([o.plants, o.empty, o.plan.length]).toEqual([0, 2, 0]);
    expect(o.advice).toContain('Paint');
  });

  it('counts sprawling crops per joined patch', () => {
    const S = 'Squash';
    expect(
      run(formula, {
        bed: grid([
          [S, null],
          [null, S],
        ]),
      }).plants,
    ).toBe(0);
    const o = run(formula, {
      bed: grid([
        [S, S, S],
        [null, null, null],
        [S, S, null],
      ]),
    });
    expect(o.plants).toBe(2);
    expect(o.advice).toContain('1 square');
  });

  it('reports spare squares against a target', () => {
    const o = run(formula, {
      bed: grid([['Lettuce', 'Lettuce', 'Lettuce']]),
      crops: [{ crop: 'lettuce', target: 6 }],
    });
    expect(o.plan[0].more).toBe(-1);
  });

  it('credits unfinished patches toward a target', () => {
    const S = 'Squash';
    const o = run(formula, {
      bed: grid([[S, S, S, null]]),
      crops: [{ crop: S, target: 2 }],
    });
    expect(o.plan[0].more).toBe(1);
    expect(o.advice).toContain('Plant 1 more square to reach your targets.');
    const q = run(formula, {
      bed: grid([['Kale', 'Kale', null, 'Kale']]),
      crops: [{ crop: 'Kale', perSquare: 0.25, target: 2 }],
    });
    expect(q.plan[0].more).toBe(6);
    const r = run(formula, {
      bed: grid([['Kale']]),
      crops: [{ crop: 'Kale', perSquare: 1.5, target: 3 }],
    });
    expect(r.plan[0].more).toBe(1);
  });

  it('reads rounded and fractional rates', () => {
    const at = (perSquare: number, n: number) =>
      run(formula, {
        bed: grid([Array(n).fill('Kale')]),
        crops: [{ crop: 'Kale', perSquare }],
      });
    expect(at(0.33, 3).plants).toBe(1);
    expect(at(0.33, 6).plants).toBe(2);
    expect(at(0.33, 2).advice).toContain('Kale needs 1 per 3 squares, so 2 squares');
    expect([0.67, 0.17, 0.14, 0.13, 0.11].map((r, k) => at(r, [3, 6, 7, 8, 9][k]).plants)).toEqual([
      2, 1, 1, 1, 1,
    ]);
    const o = at(1.5, 2);
    expect([o.plants, o.plan[0].perSquare]).toEqual([3, 1.5]);
    expect(at(1.33, 3).plants).toBe(4);
    expect(at(0.4, 5).plants).toBe(2);
    expect(at(0.45, 2).advice).toContain('3 joined squares for one plant');
    expect(at(0.45, 3).plants).toBe(1);
  });

  it('draws each wide plant over its own squares', () => {
    const S = catalog([]).find('Squash')!;
    const { wide } = tally([
      [S, S, S],
      [S, S, S],
    ]);
    expect(wide.map((q) => [q.x, q.y])).toEqual([
      [0.5, 1],
      [1.5, 1],
      [2.5, 1],
    ]);
    const four = { ...S, rate: 0.25 };
    const sq = tally(Array.from({ length: 4 }, () => Array(4).fill(four))).wide;
    expect(sq.map((q) => [q.x, q.y])).toEqual([
      [1, 1],
      [3, 1],
      [1, 3],
      [3, 3],
    ]);
    // Irregular patches keep their dots apart.
    for (const rate of [0.5, 1 / 3, 0.25, 2 / 3, 0.8])
      for (const shape of [
        ['###.', '.###', '..##'],
        ['####', '#..#', '####'],
        ['#.#.', '####', '.#.#', '####'],
      ]) {
        const c = { ...S, rate };
        const got = tally(shape.map((l) => [...l].map((v) => (v === '#' ? c : null))));
        expect(got.wide).toHaveLength(got.tallies[0].plants);
        got.wide.forEach((a, n) => {
          for (const b of got.wide.slice(n + 1))
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r - 1e-9);
        });
      }
  });

  it('handles odd names', () => {
    const o = run(formula, {
      bed: grid([['__proto__', 'constructor', '<b>']]),
      crops: ['__proto__', 'constructor', '<b>'].map((crop) => ({ crop, perSquare: 2.5 })),
    });
    expect(o.plants).toBe(6);
    expect(o.svg).toContain('&lt;b&gt;');
  });

  it('places every plant inside its square', () => {
    for (let n = 1; n <= 64; n++) {
      const s = spots(n);
      expect(s).toHaveLength(n);
      expect(s.every(([x, y]) => x > 0 && x < 1 && y > 0 && y < 1)).toBe(true);
    }
  });

  it('fits the densest drawing', () => {
    const o = run(formula, {
      bed: grid(Array.from({ length: 8 }, () => Array(16).fill('Carrot'))),
    });
    expect(o.plants).toBe(2048);
  });

  it('refuses unknown and repeated crops', () => {
    expect(refusal(formula, { bed: grid([['constructor']]) })).toContain('not a known crop');
    expect(
      refusal(formula, {
        bed: grid([['Tomato']]),
        crops: [{ crop: 'Tomato' }, { crop: 'tomatoes' }],
      }),
    ).toContain('twice');
    expect(refusal(formula, { bed: grid([['Tomato']]), crops: [{ crop: ' ' }] })).toContain('name');
  });
});
