import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { lowerBound } from './pack';

// [sizes, capacity, most per bin, optimum from scipy.optimize.milp, L2 bound]
const CASES: [number[], number, number | null, number, number][] = [
  [[11, 11, 12, 13, 7, 6, 12, 11, 14, 13, 6, 5, 11], 20, null, 9, 9],
  [[6, 7, 7, 2, 6, 5], 10, null, 5, 5],
  [[30, 15, 29, 10, 26, 12, 11, 11, 16, 17, 29, 10, 34, 24], 50, null, 6, 6],
  [[7, 12, 7, 14, 8, 11, 4, 14, 5, 11, 14, 8, 10, 12], 20, null, 8, 8],
  [[20, 34, 17, 26, 19, 10, 12, 28, 34], 50, null, 5, 5],
  [[8, 10, 5, 4, 14, 4], 20, null, 3, 3],
  [[5, 5, 7, 5, 5], 10, null, 3, 3],
  [[34, 31, 18, 20, 12, 19, 20, 10], 50, null, 4, 4],
  [[3, 7, 2, 2, 2, 5, 5], 10, null, 3, 3],
  [[16, 24, 26, 16, 33, 34, 14, 23, 30, 22, 13, 22, 23], 50, null, 7, 6],
  [[6, 4, 2, 3, 3, 5, 6, 7, 6], 10, null, 5, 5],
  [[3, 5, 4, 2, 6, 4, 4], 10, null, 3, 3],
  [[2, 3, 6, 7, 3, 2], 10, 3, 3, 3],
  [[13, 11, 6, 13, 11, 13, 6, 10, 6, 14], 20, null, 7, 7],
  [[13, 7, 7, 6, 14, 12, 7, 14], 20, null, 5, 5],
  [[5, 10, 4, 5, 5, 4, 12, 8, 7, 10, 8, 10, 13, 11], 20, null, 6, 6],
  [[33, 12, 14, 17, 25, 27, 30], 50, 3, 4, 4],
  [[18, 16, 16, 33, 10, 12], 50, null, 3, 3],
  [[7, 4, 4, 6, 8, 9, 12, 13, 6, 5, 9, 6], 20, null, 5, 5],
  [[13, 6, 13, 4, 4, 11, 9, 8, 4, 4, 13, 14, 5], 20, null, 6, 6],
  [[4, 3, 2, 2, 5, 6, 4, 7, 2], 10, 3, 4, 4],
  [[35, 20, 21, 12, 31, 25, 12], 50, null, 4, 4],
  [[6, 2, 6, 7, 5, 5, 6, 2, 6, 2, 2, 2], 10, 3, 6, 6],
  [[5, 7, 4, 5, 7, 7, 6, 5, 5], 10, null, 6, 6],
  [[26, 34, 26, 10, 19, 29], 50, null, 4, 4],
  [[7, 5, 11, 13, 14], 20, null, 3, 3],
  [[9, 8, 6, 14, 13], 20, null, 3, 3],
  [[34, 20, 31, 24, 25, 17, 20], 50, null, 4, 4],
  [[16, 30, 23, 35, 35, 34, 16, 16, 22], 50, null, 6, 6],
  [[16, 14, 14, 25, 21, 11, 32, 12, 18, 15], 50, null, 4, 4],
];

const items = (xs: number[]) => xs.map((size, i) => ({ name: `i${i}`, size }));

describe('bin packing', () => {
  it('matches an integer programming solver', () => {
    for (const [xs, capacity, maxPerBin, best] of CASES) {
      const o = run(formula, { capacity, items: items(xs), maxPerBin });
      expect(o.binCount).toBe(best);
      expect(o.optimal).toBe(true);
    }
  });

  it('computes the L2 bound', () => {
    for (const [xs, capacity, , best, l2] of CASES) {
      const b = lowerBound(
        xs.slice().sort((a, z) => z - a),
        capacity,
        xs.length,
      );
      expect(b).toBeGreaterThanOrEqual(l2);
      expect(b).toBeLessThanOrEqual(best);
    }
  });

  it('states the gap when the search stops early', () => {
    const all = formula.spec.probes!.map((p) => run(formula, p as any));
    const open = all.filter((o) => !o.optimal);
    expect(open.length).toBeGreaterThan(0);
    for (const o of open) expect(o.verdict).toContain('Not proven optimal');
    for (const o of all) expect(o.picture.length).toBeLessThan(50000);
  });

  it('adds decimals exactly', () => {
    const o = run(formula, { capacity: 0.3, items: items([0.1, 0.2]) });
    expect(o.binCount).toBe(1);
    expect(o.bins[0].free).toBe(0);
    expect(
      run(formula, { capacity: 0.7, items: items([0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1]) }).binCount,
    ).toBe(1);
  });

  it('groups repeated items and escapes names', () => {
    const o = run(formula, {
      capacity: 10,
      items: [
        { name: '<b>&', size: 5, quantity: 2 },
        { name: '__proto__', size: 10 },
      ],
    });
    expect(o.bins.map((b: any) => b.contents).sort()).toEqual(['<b>& ×2', '__proto__']);
    expect(o.picture).toContain('&lt;b&gt;&amp;');
  });

  it('handles one item per bin', () => {
    expect(run(formula, { capacity: 100, items: items([1, 2, 3]), maxPerBin: 1 }).binCount).toBe(3);
  });

  it('refuses oversized items, too many items, and repeated names', () => {
    expect(refusal(formula, { capacity: 5, items: items([6]) })).toContain('larger than one bin');
    expect(
      refusal(formula, {
        capacity: 5,
        items: [
          { name: 'a', size: 1, quantity: 100 },
          { name: 'b', size: 1, quantity: 100 },
        ],
      }),
    ).toContain('200 items');
    expect(
      refusal(formula, {
        capacity: 5,
        items: [
          { name: 'a', size: 1 },
          { name: 'a', size: 2 },
        ],
      }),
    ).toContain('Two entries');
  });
});
