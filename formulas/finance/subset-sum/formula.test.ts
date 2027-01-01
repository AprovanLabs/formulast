import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { meet } from './meet';
import { search } from './solve';

const items = (...xs: number[]) => xs.map((amount) => ({ amount }));
const rows = (o: Record<string, any>) => o.detail.solutions.map((s: any) => s.rows);

describe('subset sum', () => {
  it('adds cents exactly', () => {
    const o = run(formula, { items: items(0.1, 0.2, 0.7), target: 0.3 });
    expect(rows(o)).toEqual([[1, 2]]);
    expect(o.solutions[0].total).toBe(0.3);
  });

  it('handles negatives and a zero target', () => {
    expect(rows(run(formula, { items: items(5, -5, 3), target: 0 }))).toEqual([[1, 2]]);
    expect(rows(run(formula, { items: items(-40, -2.5, 10), target: -42.5 }))).toEqual([[1, 2]]);
  });

  it('prefers fewer items and treats duplicates as separate', () => {
    const o = run(formula, { items: items(10, 10, 20), target: 20 });
    expect(rows(o)).toEqual([[3], [1, 2]]);
    expect(o.search).toBe('exhaustive');
  });

  it('ranks closer totals first within a size', () => {
    const o = run(formula, { items: items(98, 100.5, 100), target: 100, tolerance: 2 });
    expect(rows(o)).toEqual([[3], [2], [1]]);
  });

  it('says when it stopped early with enough solutions', () => {
    const o = run(formula, { items: items(5, 5, 5), target: 10, maxSolutions: 2 });
    expect(o.search).toBe('enough');
    expect(o.optimal).toBe(true);
    expect(o.detail.exhaustive).toBe(false);
  });

  it('never returns the empty subset', () => {
    const o = run(formula, { items: items(4), target: 0 });
    expect(o.solutions).toEqual([]);
    expect(o.search).toBe('exhaustive');
  });

  it('reports the step limit honestly', () => {
    const v = Array.from({ length: 30 }, (_, i) => 1000 + ((i * 7919) % 5000));
    const r = search(v, 43457, 0, 5, 200, 0);
    expect(r.stopped).toBe('limit');
    expect(r.exhaustive).toBe(false);
    expect(r.optimal).toBe(false);
    const target = v.slice(0, 12).reduce((a, b) => a + b, 0);
    const s = search(v, target, 0, 5, 100, 0);
    expect(s.found.length).toBe(1);
    expect(s.found[0].items.reduce((a, i) => a + v[i], 0)).toBe(target);
    expect(s.optimal).toBe(false);
  });

  it('finds a seven-item match among 25 amounts', () => {
    const xs = [
      2471.77, 2541.34, 2468.9, 2762.55, 1095.63, 1068.15, 2783.87, 2594.36, 1076.08, 593.47,
      2441.43, 1690.69, 843.41, 575.37, 2924.3, 319.57, 2177.01, 2474.99, 925.72, 178.64, 2870.23,
      431.16, 412.21, 286.92, 1097.23,
    ];
    const o = run(formula, { items: items(...xs), target: 11967.38 });
    expect(rows(o)[0]).toEqual([1, 8, 11, 15, 19, 20, 22]);
    expect(o.optimal).toBe(true);
    expect(o.detail.clearedSize).toBeGreaterThanOrEqual(6);
  });

  it('proves that no combination of 24 amounts fits', () => {
    // Every amount but the first two is a multiple of ten, so no total ends in 7.
    const v = [2, 3, ...Array.from({ length: 22 }, (_, i) => 10 * (1000 + ((i * 7919) % 5000)))];
    const r = search(v, 400007, 0, 5);
    expect(r.found).toEqual([]);
    expect(r.exhaustive).toBe(true);
  });

  it('does not claim optimality for a match found past the limit', () => {
    let seed = 7;
    const v = Array.from({ length: 60 }, () => {
      seed = (seed * 16807) % 2147483647;
      return 10000 + (seed % 290000);
    });
    const target = v.slice(0, 20).reduce((a, b) => a + b, 0);
    const r = search(v, target, 0, 5);
    expect(r.stopped).toBe('limit');
    expect(r.exhaustive).toBe(false);
    expect(r.optimal).toBe(false);
    expect(r.found).toHaveLength(1);
    expect(r.found[0].items.reduce((a, i) => a + v[i], 0)).toBe(target);
    expect(r.found[0].items.length).toBeGreaterThan(r.cleared);
  });

  it('agrees with brute force', () => {
    const v = [12, -7, 5, 19, 3, -2, 8, 8];
    for (const target of [0, 11, 20, 31]) {
      const all: number[][] = [];
      for (let m = 1; m < 256; m++) {
        const c = v.map((_, i) => i).filter((i) => m & (1 << i));
        if (Math.abs(c.reduce((a, i) => a + v[i], 0) - target) <= 1) all.push(c);
      }
      const off = (c: number[]) => Math.abs(c.reduce((a, i) => a + v[i], 0) - target);
      all.sort((a, b) => {
        if (a.length !== b.length) return a.length - b.length;
        if (off(a) !== off(b)) return off(a) - off(b);
        const i = a.findIndex((x, j) => x !== b[j]);
        return i < 0 ? 0 : a[i] - b[i];
      });
      expect(search(v, target, 1, 20).found.map((s) => s.items)).toEqual(all.slice(0, 20));
      // The same ranking from the meet-in-the-middle pass.
      expect(search(v, target, 1, 20, 0).found.map((s) => s.items)).toEqual(all.slice(0, 20));
      const idx = v.map((_, i) => i);
      expect(meet(v, idx, target, 1, 20, 1, 1e5).found.map((s) => s.items)).toEqual(
        all.slice(0, 20),
      );
    }
  });

  it('refuses fractions of a cent', () => {
    expect(refusal(formula, { items: items(1), target: 1.001 })).toContain('two decimal places');
    expect(refusal(formula, { items: items(1), target: 1, tolerance: 0.005 })).toContain('cents');
  });

  it('copes with the largest amounts', () => {
    const o = run(formula, { items: items(9999999999.99, 0.01, -1e10), target: 1e10 });
    expect(rows(o)).toEqual([[1, 2]]);
  });
});
