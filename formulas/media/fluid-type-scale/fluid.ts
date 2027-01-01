import { num } from '../_shared/w3-design-css';

export interface Span {
  /** Widths in px between which sizes change. */
  w0: number;
  w1: number;
}

/** Size in px at width w, moving in a straight line from a at w0 to b at w1. */
export function sizeAt(a: number, b: number, { w0, w1 }: Span, w: number) {
  if (w <= w0) return a;
  if (w >= w1) return b;
  return a + ((b - a) * (w - w0)) / (w1 - w0);
}

/** Slope in px per px of width, and the size the line would have at width 0. */
export function lineOf(a: number, b: number, { w0, w1 }: Span) {
  const slope = (b - a) / (w1 - w0);
  return { slope, intercept: a - slope * w0 };
}

export function clampCss(
  a: number,
  b: number,
  span: Span,
  per: number,
  unit: string,
  fluidUnit: string,
) {
  const len = (v: number) => `${num(v / per, 4)}${unit}`;
  const [lo, hi] = [len(Math.min(a, b)), len(Math.max(a, b))];
  if (lo === hi) return lo;
  const { slope, intercept } = lineOf(a, b, span);
  return `clamp(${lo}, ${len(intercept)} ${slope < 0 ? '-' : '+'} ${num(Math.abs(slope) * 100, 4)}${fluidUnit}, ${hi})`;
}

const SHIRTS = ['3xs', '2xs', 'xs', 'sm', 'base', 'md', 'lg', 'xl'];
/** T-shirt name of a step, with step 0 as base. */
export function shirt(n: number) {
  if (n > 3) return `${n - 2}xl`;
  if (n < -4) return `${-n - 1}xs`;
  return SHIRTS[n + 4];
}

/** Up to `most` indexes spread over n items, keeping both ends and `keep`. */
export function spread(n: number, most: number, keep: number): number[] {
  if (n <= most) return Array.from({ length: n }, (_, i) => i);
  const pick = new Set<number>();
  for (let i = 0; i < most; i++) pick.add(Math.round((i * (n - 1)) / (most - 1)));
  if (keep >= 0 && !pick.has(keep)) {
    const inner = [...pick].slice(1, -1);
    inner.sort((p, q) => Math.abs(p - keep) - Math.abs(q - keep));
    pick.delete(inner[0]);
    pick.add(keep);
  }
  return [...pick].sort((p, q) => p - q);
}
