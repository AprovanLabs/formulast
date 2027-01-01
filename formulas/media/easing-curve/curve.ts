/** Control points x1, y1, x2, y2 of a curve from (0, 0) to (1, 1). */
export type Curve = readonly [number, number, number, number];

export const Y_MIN = -1;
export const Y_MAX = 2;

export const PRESETS: { name: string; css?: string; c: Curve }[] = [
  { name: 'Ease', css: 'ease', c: [0.25, 0.1, 0.25, 1] },
  { name: 'Ease in', css: 'ease-in', c: [0.42, 0, 1, 1] },
  { name: 'Ease out', css: 'ease-out', c: [0, 0, 0.58, 1] },
  { name: 'Ease in out', css: 'ease-in-out', c: [0.42, 0, 0.58, 1] },
  { name: 'Linear', css: 'linear', c: [0, 0, 1, 1] },
  { name: 'Out cubic', c: [0.33, 1, 0.68, 1] },
  { name: 'In out cubic', c: [0.65, 0, 0.35, 1] },
  { name: 'Out expo', c: [0.16, 1, 0.3, 1] },
  { name: 'Out back', c: [0.34, 1.56, 0.64, 1] },
  { name: 'In out back', c: [0.68, -0.6, 0.32, 1.6] },
];

export const presetOf = (c: Curve) => PRESETS.find((p) => p.c.every((v, i) => v === c[i]));

/** One coordinate at curve parameter t. */
export const bez = (a: number, b: number, t: number) => {
  const u = 1 - t;
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
};
const slope = (a: number, b: number, t: number) => {
  const u = 1 - t;
  return 3 * u * u * a + 6 * u * t * (b - a) + 3 * t * t * (1 - b);
};

/** The parameter where the curve reaches time x. With x1 and x2 in 0–1, x never turns back. */
export function paramAt(c: Curve, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 60; i++) {
    const d = bez(c[0], c[2], t) - x;
    if (Math.abs(d) < 1e-13) break;
    if (d > 0) hi = t;
    else lo = t;
    const s = slope(c[0], c[2], t);
    const next = s > 1e-9 ? t - d / s : -1;
    t = next > lo && next < hi ? next : (lo + hi) / 2;
  }
  return t;
}

/** Progress at time x. */
export const ease = (c: Curve, x: number) =>
  x <= 0 ? 0 : x >= 1 ? 1 : bez(c[1], c[3], paramAt(c, x));

/** Rate of progress at time x, or null where the curve stands vertical. */
export function speed(c: Curve, x: number): number | null {
  const t = paramAt(c, x);
  const dx = slope(c[0], c[2], t);
  const dy = slope(c[1], c[3], t);
  if (dx > 1e-9) return dy / dx;
  // Both rates vanish at a cusp or a doubled control point; look just beside it.
  if (Math.abs(dy) > 1e-9) return null;
  const e = 1e-4;
  const [a, b] = [Math.max(0, t - e), Math.min(1, t + e)];
  const run = bez(c[0], c[2], b) - bez(c[0], c[2], a);
  return run > 1e-15 ? (bez(c[1], c[3], b) - bez(c[1], c[3], a)) / run : null;
}

/** Parameters where progress turns around. */
export function turns(c: Curve): number[] {
  const [, p, , q] = c;
  // dy/dt ÷ 3 = A t² + B t + C
  const A = 3 * p - 3 * q + 1;
  const B = 2 * (q - 2 * p);
  const C = p;
  let roots: number[];
  if (Math.abs(A) < 1e-12) roots = Math.abs(B) < 1e-12 ? [] : [-C / B];
  else {
    const d = B * B - 4 * A * C;
    if (d < 0) return [];
    const k = -0.5 * (B + (B < 0 ? -1 : 1) * Math.sqrt(d));
    roots = k === 0 ? [0] : [k / A, C / k];
  }
  return roots.filter((t) => t > 0 && t < 1).sort((a, b) => a - b);
}

/** Lowest and highest progress along the curve. */
export function extent(c: Curve): [number, number] {
  const ys = [0, 1, ...turns(c).map((t) => bez(c[1], c[3], t))];
  return [Math.min(...ys), Math.max(...ys)];
}

/** The first time progress reaches `goal`, between 0 and 1. */
export function timeTo(c: Curve, goal: number): number {
  const stops = [0, ...turns(c), 1];
  for (let i = 1; i < stops.length; i++) {
    let [lo, hi] = [stops[i - 1], stops[i]];
    if (bez(c[1], c[3], hi) < goal) continue;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (bez(c[1], c[3], mid) < goal) lo = mid;
      else hi = mid;
    }
    return bez(c[0], c[2], (lo + hi) / 2);
  }
  return 1;
}

export const cssOf = (c: Curve) => `cubic-bezier(${c.join(', ')})`;
