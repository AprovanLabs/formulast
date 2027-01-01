import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

function brute(w: number[], q: number) {
  const n = w.length;
  const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));
  const swings = w.map(() => 0);
  const ss = w.map(() => 0);
  for (let mask = 0; mask < 1 << n; mask++) {
    let t = 0;
    let k = 0;
    w.forEach((x, i) => {
      if (mask & (1 << i)) {
        t += x;
        k++;
      }
    });
    if (t >= q) continue;
    w.forEach((x, i) => {
      if (!(mask & (1 << i)) && t + x >= q) {
        swings[i]++;
        ss[i] += (fact(k) * fact(n - k - 1)) / fact(n);
      }
    });
  }
  return { swings, ss };
}

it('matches enumeration on both sides of half the votes', () => {
  const w = [7, 5, 4, 4, 2, 1];
  const members = w.map((weight, i) => ({ name: `M${i}`, weight }));
  for (const quota of [1, 5, 11, 12, 13, 17, 23]) {
    const r = run(formula, { members, quota });
    const b = brute(w, quota);
    r.power.forEach((p: { swings: number; shapley: number }, i: number) => {
      expect(p.swings).toBe(b.swings[i]);
      expect(p.shapley).toBeCloseTo(b.ss[i] * 100, 8);
    });
  }
});
