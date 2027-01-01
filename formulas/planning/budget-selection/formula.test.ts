import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { knapsack, knapsackSearch } from './knapsack';

type Item = { name: string; cost: number; value: number; required: boolean };

/** Tries every subset. Costs and values are in hundredths. */
function brute(items: Item[], budget: number, k: number) {
  let best = [-1, 0];
  for (let m = 0; m < 1 << items.length; m++) {
    let c = 0;
    let v = 0;
    let n = 0;
    let ok = true;
    items.forEach((it, i) => {
      if (m & (1 << i)) {
        c += Math.round(it.cost * 100);
        v += Math.round(it.value * 100);
        n++;
      } else if (it.required) ok = false;
    });
    if (
      ok &&
      c <= Math.round(budget * 100) &&
      n <= k &&
      (v > best[0] || (v === best[0] && c < best[1]))
    )
      best = [v, c];
  }
  return best;
}

const item = (name: string, cost: number, value: number, required = false) => ({
  name,
  cost,
  value,
  required,
});

describe('budget selection', () => {
  it('matches brute force on random decimal instances', () => {
    const r = seeded(42);
    for (let t = 0; t < 150; t++) {
      const n = 4 + Math.floor(r() * 8);
      const items = Array.from({ length: n }, (_, i) =>
        item(
          `i${i}`,
          r() < 0.1 ? 0 : Math.round(r() * 2000) / 100,
          Math.round(r() * (t % 2 ? 3000 : 500)) / 100,
          r() < 0.1,
        ),
      );
      const budget = Math.round(r() * n * 900) / 100;
      const k = t % 3 ? null : 1 + Math.floor(r() * n);
      const [v, c] = brute(items, budget, k ?? n);
      if (v < 0) {
        expect(() => refusal(formula, { budget, items, maxItems: k })).not.toThrow();
        continue;
      }
      const o = run(formula, { budget, items, maxItems: k });
      expect(o.optimal).toBe(true);
      expect(o.totalValue).toBeCloseTo(v / 100, 9);
      expect(o.totalCost).toBeCloseTo(c / 100, 9);
    }
  });

  it('branch and bound agrees with brute force', () => {
    const r = seeded(7);
    for (let t = 0; t < 150; t++) {
      const n = 6 + Math.floor(r() * 7);
      const cost = Array.from({ length: n }, () => (r() < 0.1 ? 0 : 1 + Math.floor(r() * 50)));
      const val = cost.map((c) => 1 + (t % 2 ? c + 5 : Math.floor(r() * 60)));
      const cap = Math.floor(r() * n * 20);
      const k = t % 3 ? n : 1 + Math.floor(r() * (n - 1));
      const [v] = brute(
        cost.map((c, i) => item(`${i}`, c, val[i])),
        cap,
        k,
      );
      const got = knapsackSearch(cost, val, cap, k);
      expect(got.optimal).toBe(true);
      expect(got.value * 100).toBe(v);
      expect(got.chosen.reduce((s, i) => s + val[i], 0)).toBe(got.value);
      expect(got.chosen.reduce((s, i) => s + cost[i], 0)).toBe(got.cost);
      expect(got.chosen.length).toBeLessThanOrEqual(k);
    }
  });

  it('keeps the item limit and the optimum when cheap free items are mixed in', () => {
    const over = knapsackSearch(
      [0, 7, 7, 0, 8, 0, 7, 4, 3, 8, 0, 0, 6],
      [38, 20, 25, 19, 37, 36, 34, 26, 21, 27, 1, 12, 22],
      10,
      5,
    );
    expect(over.chosen.length).toBeLessThanOrEqual(5);
    expect(over.value).toBe(148);
    const r = seeded(3);
    for (let t = 0; t < 3000; t++) {
      const n = 4 + Math.floor(r() * 10);
      const k = 1 + Math.floor(r() * (n - 1));
      const cost = Array.from({ length: n }, () => (r() < 0.25 ? 0 : 1 + Math.floor(r() * 8)));
      const val = cost.map(() => 1 + Math.floor(r() * (t % 2 ? 500 : 40)));
      const cap = Math.floor(r() * 15);
      const got = knapsackSearch(cost, val, cap, k);
      if (got.chosen.length > k || got.value !== knapsack(cost, val, cap, k).value)
        throw new Error(`wrong selection for ${JSON.stringify([cost, val, cap, k])}`);
    }
  });

  it('reports a valid bound when the search stops early', () => {
    const base = formula.spec.examples[0].inputs;
    let stopped = 0;
    for (const p of formula.spec.probes!) {
      const o = run(formula, { ...base, ...p } as any);
      if (!o.optimal) {
        stopped++;
        expect(o.upperBound).toBeGreaterThan(o.totalValue);
      }
    }
    expect(stopped).toBeGreaterThan(0);
  });

  it('adds decimals exactly', () => {
    const o = run(formula, { budget: 0.3, items: [item('a', 0.1, 1), item('b', 0.2, 1)] });
    expect(o.count).toBe(2);
    expect(o.totalCost).toBe(0.3);
    expect(o.leftover).toBe(0);
  });

  it('prefers the cheaper of two equal sets and skips worthless items', () => {
    const o = run(formula, {
      budget: 10,
      items: [item('dear', 9, 5), item('cheap', 6, 5), item('free', 0, 0)],
    });
    expect(o.chosen.map((x: Item) => x.name)).toEqual(['cheap']);
  });

  it('keeps a worthless required item', () => {
    const o = run(formula, { budget: 10, items: [item('must', 4, 0, true), item('b', 7, 3)] });
    expect(o.chosen.map((x: Item) => x.name)).toEqual(['must']);
  });

  it('handles a zero budget and odd names', () => {
    const o = run(formula, {
      budget: 0,
      items: [item('__proto__', 0, 2), item('constructor', 1, 9)],
    });
    expect(o.used).toBeNull();
    expect(o.chosen).toEqual([{ name: '__proto__', cost: 0, value: 2, ratio: null }]);
  });

  it('refuses impossible and malformed input', () => {
    const two = [item('a', 1, 1, true), item('b', 1, 1, true)];
    expect(refusal(formula, { budget: 5, items: two, maxItems: 1 })).toContain('limit of 1');
    expect(refusal(formula, { budget: 1, items: two })).toContain('more than the budget');
    expect(refusal(formula, { budget: 5, items: [item(' ', 1, 1)] })).toContain('name');
    expect(refusal(formula, { budget: 5, items: [item('a', 1, 1), item(' a', 1, 1)] })).toContain(
      'Two entries',
    );
  });
});
