import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const pts = (x: number[], y: number[]) => x.map((v, i) => ({ x: v, y: y[i] }));
const methods = ['linear', 'spline', 'pchip', 'nearest', 'previous', 'next'] as const;

// Reference values from scipy.interpolate (CubicSpline natural, PchipInterpolator, interp1d).
const cases: ({ x: number[]; y: number[]; q: number[] } & Record<
  (typeof methods)[number],
  number[]
>)[] = [
  {
    x: [0.65, 2.3],
    y: [4.02, -4.57],
    q: [0.19, 3.038, -0.093, 0.124, 3.111, 2.3],
    linear: [6.414787879, -8.412072727, 7.88810303, 6.758387879, -8.792115152, -4.57],
    spline: [6.414787879, -8.412072727, 7.88810303, 6.758387879, -8.792115152, -4.57],
    pchip: [6.414787879, -8.412072727, 7.88810303, 6.758387879, -8.792115152, -4.57],
    nearest: [4.02, -4.57, 4.02, 4.02, -4.57, -4.57],
    previous: [4.02, -4.57, 4.02, 4.02, -4.57, -4.57],
    next: [4.02, -4.57, 4.02, 4.02, -4.57, -4.57],
  },
  {
    x: [1.98, 3.28, 4.96],
    y: [4.94, -0.87, -2.93],
    q: [4.904, 4.318, 3.532, 5.047, 3.714, 3.28],
    linear: [-2.861333333, -2.142785714, -1.179, -3.036678571, -1.402166667, -0.87],
    spline: [-2.912468606, -2.643963024, -1.541248471, -2.957361188, -1.914648998, -0.87],
    pchip: [-2.926844524, -2.556374031, -1.35421065, -2.922199822, -1.682206491, -0.87],
    nearest: [-2.93, -2.93, -0.87, -2.93, -0.87, -0.87],
    previous: [-0.87, -0.87, -0.87, -2.93, -0.87, -0.87],
    next: [-2.93, -2.93, -2.93, -2.93, -2.93, -0.87],
  },
  {
    x: [2.95, 3.8, 5.6, 7.2, 8.46, 10.35],
    y: [-1.47, 7.03, 8.01, -3.07, 2.01, -0.84],
    q: [2.731, 10.372, 5.992, 3.338, 8.28, 3.8],
    linear: [-3.66, -0.8731746032, 5.2954, 2.41, 1.284285714, 7.03],
    spline: [-3.889697878, -0.9313901599, 4.891204179, 2.755064395, 1.211112313, 7.03],
    pchip: [-4.083013913, -0.9406867827, 6.34065673, 3.608954426, 1.728600583, 7.03],
    nearest: [-1.47, -0.84, 8.01, -1.47, 2.01, 7.03],
    previous: [-1.47, -0.84, 8.01, -1.47, -3.07, 7.03],
    next: [-1.47, -0.84, -3.07, 7.03, 2.01, 7.03],
  },
  {
    x: [0.85, 3.58, 4.47, 4.86, 5.7, 6.93, 8.5, 11.24, 13.43],
    y: [0.09, -4.75, -2.6, 9.95, 1.9, 5.37, -4.18, -4.49, 7.69],
    q: [8.421, 4.351, 4.477, 1.151, 2.368, 3.58],
    linear: [-3.699458599, -2.88747191, -2.37474359, -0.4436410256, -2.601252747, -4.75],
    spline: [-3.526382712, -5.403628615, -2.395973581, 0.6334774154, 1.197512131, -4.75],
    pchip: [-4.09255358, -3.157009588, -2.553848966, -1.248690794, -4.210711646, -4.75],
    nearest: [-4.18, -2.6, -2.6, 0.09, -4.75, -4.75],
    previous: [5.37, -4.75, -2.6, 0.09, 0.09, -4.75],
    next: [-4.18, -2.6, 9.95, -4.75, -4.75, -4.75],
  },
];

describe('agrees with reference implementations', () => {
  for (const c of cases)
    for (const method of methods)
      it(`${method} over ${c.x.length} points`, () => {
        const o = run(formula, {
          points: pts(c.x, c.y).reverse(),
          queries: c.q,
          method,
          outside: 'extend',
        });
        o.results.forEach((r: any, i: number) => {
          expect(Math.abs(r.y - c[method][i])).toBeLessThan(1e-7 * Math.max(1, Math.abs(r.y)));
        });
      });
});

const points = pts([0, 1, 2], [0, 10, 30]);
it('applies each policy outside the table', () => {
  const at = (outside: string) =>
    run(formula, { points, queries: [-1, 3], outside }).results.map((r: any) => r.y);
  expect(at('extend')).toEqual([-10, 50]);
  expect(at('clamp')).toEqual([0, 30]);
  expect(at('blank')).toEqual([null, null]);
  expect(refusal(formula, { points, queries: [3] })).toContain('outside the table');
});
it('takes the lower point when a lookup sits midway', () => {
  expect(run(formula, { points, queries: [0.5], method: 'nearest' }).first).toBe(0);
});
it('refuses repeated or crowded x values', () => {
  expect(refusal(formula, { points: pts([1, 1], [0, 1]), queries: [1] })).toContain('twice');
  expect(refusal(formula, { points: pts([0, 1e-20, 1e10], [0, 1, 2]), queries: [1] })).toContain(
    'too close',
  );
});
it('refuses runaway extrapolation', () => {
  expect(
    refusal(formula, {
      points: pts([0, 1e-90, 2e-90], [0, 1e10, -1e10]),
      queries: [1e15],
      method: 'spline',
      outside: 'extend',
    }),
  ).toContain('extreme');
});
