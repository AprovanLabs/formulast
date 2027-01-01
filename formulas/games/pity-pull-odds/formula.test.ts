import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import { targetsAfter } from './pity';

const paper = { baseRate: 0.6, hardPity: 90, softPity: true, softStart: 74, softStep: 5.85 };

it('matches the published quantiles for repeated featured targets', () => {
  const cases = [
    [2, 187.01, 265],
    [3, 280.52, 383],
    [5, 467.53, 593],
    [10, 935.06, 1111],
  ];
  for (const [copies, mean, q90] of cases) {
    const r = run(formula, { ...paper, pulls: 100, featured: 50, copies });
    expect(r.expected).toBeCloseTo(mean, 1);
    expect(r.likely).toBe(q90);
  }
});

it('matches the published waiting times partway through a cycle', () => {
  for (const [currentPity, mean] of [
    [70, 7.68],
    [80, 1.92],
    [89, 1],
  ])
    expect(run(formula, { ...paper, pulls: 5, currentPity }).expected).toBeCloseTo(mean, 2);
});

it('agrees with a step-by-step simulation of the states', () => {
  // Small and large enough to take each route through the convolution.
  for (const [hard, copies] of [
    [12, 2],
    [60, 4],
  ]) {
    const p = { base: 0.05, hard, softStart: hard - 5, softStep: 0.1 };
    const { dist, mean, worst } = targetsAfter(p, 3, 0.4, false, copies);
    expect(dist.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(dist.reduce((a, x, i) => a + x * i, 0)).toBeCloseTo(mean, 7);
    // states[c][g][k]
    let states = Array.from({ length: copies }, () => [0, 1].map(() => new Array(hard).fill(0)));
    states[0][0][3] = 1;
    for (let t = 1; t <= worst; t++) {
      const next = Array.from({ length: copies }, () => [0, 1].map(() => new Array(hard).fill(0)));
      let done = 0;
      for (let c = 0; c < copies; c++)
        for (let g = 0; g < 2; g++)
          for (let k = 0; k < hard; k++) {
            const m = states[c][g][k];
            if (!m) continue;
            const n = k + 1;
            const r =
              n === hard
                ? 1
                : Math.min(1, p.base + (n >= p.softStart ? p.softStep * (n - p.softStart + 1) : 0));
            if (r < 1) next[c][g][k + 1] += m * (1 - r);
            const hit = m * r * (g ? 1 : 0.4);
            next[c][1][0] += m * r - hit;
            if (c + 1 === copies) done += hit;
            else next[c + 1][0][0] += hit;
          }
      expect(Math.abs(dist[t] - done)).toBeLessThan(1e-10);
      states = next;
    }
  }
});

it('handles certain outcomes and the largest inputs', () => {
  expect(run(formula, { pulls: 3, baseRate: 100, hardPity: 200, copies: 3 }).chance).toBe(100);
  const r = run(formula, { pulls: 3999, baseRate: 0, hardPity: 200, copies: 10, featured: 0 });
  expect(r.chance).toBeLessThan(1e-8);
  expect(r.worst).toBe(4000);
  expect(r.median).toBe(4000);
  expect(r.curve.length).toBeLessThanOrEqual(200);
});

it('refuses soft pity after hard pity', () => {
  expect(
    refusal(formula, {
      pulls: 5,
      baseRate: 1,
      hardPity: 50,
      softPity: true,
      softStart: 60,
      softStep: 5,
    }),
  ).toContain('before');
});
