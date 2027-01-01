import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import { bez, type Curve, ease, extent, PRESETS, speed, timeTo } from './curve';
import formula from './formula';

const near = (a: number, b: number, tol = 1e-8) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

const ODD: Curve[] = [
  [0, 0, 0, 0],
  [1, 1, 1, 1],
  [1, 0, 0, 1],
  [1, 2, 0, -1],
  [0, 2, 1, -1],
  [0, 1, 1, 0],
  [0.5, 0.5, 0.5, 0.5],
  [0, -1, 0, 2],
];
const ALL = [...PRESETS.map((p) => p.c), ...ODD];

it('inverts the curve back to the same point', () => {
  for (const c of ALL)
    for (let k = 1; k < 50; k++) {
      const t = k / 50;
      const x = bez(c[0], c[2], t);
      if (x > 1e-6 && x < 1 - 1e-6) near(ease(c, x), bez(c[1], c[3], t), 1e-5);
    }
});

it('finds extremes and the halfway point like a dense scan', () => {
  for (const c of ALL) {
    let [lo, hi, half] = [0, 1, -1];
    for (let k = 0; k <= 20000; k++) {
      const t = k / 20000;
      const y = bez(c[1], c[3], t);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
      if (half < 0 && y >= 0.5) half = bez(c[0], c[2], t);
    }
    const [a, b] = extent(c);
    near(a, lo, 1e-6);
    near(b, hi, 1e-6);
    near(timeTo(c, 0.5), half, 1e-3);
  }
});

it('matches a numerical slope', () => {
  for (const { c } of PRESETS)
    for (const x of [0.1, 0.4, 0.8])
      near(speed(c, x)!, (ease(c, x + 1e-6) - ease(c, x - 1e-6)) / 2e-6, 1e-5);
});

it('handles degenerate curves', () => {
  near(speed([0, 0, 1, 1], 0.3)!, 1);
  near(speed([0, 0, 0, 0], 0)!, 1, 1e-6);
  expect(speed([0, 1, 1, 0], 0)).toBeNull();
  const o = run(formula, { x1: 1, y1: 0, x2: 0, y2: 1, from: 5, to: 5 });
  near(o.progress, 50, 1e-4);
  expect(o.samples.every((s: any) => s.sampled === 5)).toBe(true);
});

it('writes CSS', () => {
  const o = run(formula, {
    x1: 0.2,
    y1: -0.3,
    x2: 0.4,
    y2: 1.2,
    property: 'Opacity',
    duration: 250,
  });
  expect(o.css).toContain('transition: opacity 250ms var(--ease-custom);');
  expect(o.css).toContain('cubic-bezier(0.2, -0.3, 0.4, 1.2)');
  expect(o.keyword).toBeNull();
  expect(refusal(formula, { x1: 0, y1: 0, x2: 1, y2: 1, property: '' })).toContain('property');
});
