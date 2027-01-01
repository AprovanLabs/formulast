import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import { CATALOG, catalog, rateFor, spots } from './bed';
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
