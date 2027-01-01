import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

function brute(w: number[], q: number) {
  const n = w.length;
  const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));
  const swings = w.map(() => 0);
  const ss = w.map(() => 0);
  let winning = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    let t = 0;
    let k = 0;
    w.forEach((x, i) => {
      if (mask & (1 << i)) {
        t += x;
        k++;
      }
    });
    if (t >= q) {
      winning++;
      continue;
    }
    w.forEach((x, i) => {
      if (!(mask & (1 << i)) && t + x >= q) {
        swings[i]++;
        ss[i] += (fact(k) * fact(n - k - 1)) / fact(n);
      }
    });
  }
  return { swings, ss, winning };
}

it('matches enumeration on both sides of half the votes', () => {
  const w = [7, 5, 4, 4, 2, 1];
  const members = w.map((weight, i) => ({ name: `M${i}`, weight }));
  for (const quota of [1, 5, 11, 12, 13, 17, 23]) {
    const r = run(formula, { members, quota });
    const b = brute(w, quota);
    expect(r.winning).toBeCloseTo((b.winning / 2 ** w.length) * 100, 8);
    r.power.forEach((p: { swings: number; shapley: number }, i: number) => {
      expect(p.swings).toBe(b.swings[i]);
      expect(p.shapley).toBeCloseTo(b.ss[i] * 100, 8);
    });
  }
});

it('counts exactly with votes in the millions', () => {
  const w = [812345677, 1234567, 400000001, 999999937, 1234567, 76543210, 300000000];
  const members = w.map((weight, i) => ({ name: `M${i}`, weight }));
  const total = w.reduce((a, b) => a + b, 0);
  for (const quota of [1, 1234568, 812345677, Math.floor(total / 2) + 1, total - 1234567, total]) {
    const r = run(formula, { members, quota });
    const b = brute(w, quota);
    expect(r.winning).toBeCloseTo((b.winning / 2 ** w.length) * 100, 8);
    r.power.forEach((p: { swings: number; shapley: number }, i: number) => {
      expect(p.swings).toBe(b.swings[i]);
      expect(p.shapley).toBeCloseTo(b.ss[i] * 100, 8);
    });
  }
});

it('handles the largest group', () => {
  const members = Array.from({ length: 20 }, (_, i) => ({ name: `M${i}`, weight: 50000000 + i }));
  const r = run(formula, { members, quota: 500000000 });
  // Any 10 members win.
  for (const p of r.power) {
    expect(p.swings).toBe(92378);
    expect(p.shapley).toBeCloseTo(5, 8);
  }
});
