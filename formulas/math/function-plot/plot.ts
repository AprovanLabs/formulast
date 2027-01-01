import { quantile } from 'formulast';
import {
  type BreakKind,
  chase,
  dust,
  edge,
  type Fn,
  findRoots,
  findTurns,
  grid,
  type Meter,
  minimize,
  type Root,
  scaleOf,
  type Turn,
} from '../_shared/w2-expressions-numerics';

export type Pt = [number, number];
export interface Gap {
  x: number;
  kind: BreakKind;
}
export interface Traced {
  xs: number[];
  ys: number[];
  pieces: Pt[][];
  gaps: Gap[];
  roots: Root[];
  turns: Turn[];
  flat: boolean;
  cut: boolean;
}

const ok = Number.isFinite;

/** Samples a curve, splits it at breaks and domain edges, and finds its features. */
export function trace(
  fn: Fn,
  lo: number,
  hi: number,
  n: number,
  meter: Meter,
  share: number,
  extrema: boolean,
  terms: Fn,
): Traced {
  const floor = Math.max(0, meter.left - share);
  const xs = grid(lo, hi, n);
  const ys = xs.map(fn);
  const h = (hi - lo) / n;
  const scale = scaleOf(ys);
  const scan = findRoots(fn, xs, ys, {
    most: 16,
    tol: 1e-12,
    meter,
    reserve: floor + share * 0.25,
    noise: (x) => Math.min(scale, terms(x)),
    local: true,
  });
  const gaps: Gap[] = scan.breaks.map((b) => ({ ...b }));
  const finite = ys.filter(ok);
  const mid = finite.length ? quantile(finite, 0.5) : 0;
  const hasGap = (a: number, b: number) => gaps.some((g) => g.x >= a && g.x <= b);
  const spare = () => meter.left > floor + share * 0.1;

  // A single undefined sample with the curve climbing toward it on both sides.
  for (let i = 1; i < n; i++) {
    if (ok(ys[i]) || !ok(ys[i - 1]) || !ok(ys[i + 1])) continue;
    const climbs = (k: number) => {
      const near = fn(xs[i] + k * h * 0.01);
      const before = ys[i + 2 * k];
      const step = ok(before) ? Math.abs(ys[i + k] - before) : scale;
      return Math.abs(near) === Infinity || Math.abs(near - ys[i + k]) > 2 * step;
    };
    if (climbs(-1) || climbs(1)) gaps.push({ x: xs[i], kind: 'pole' });
  }

  // Same-signed poles show up as sharp spikes.
  let chases = 0;
  for (let i = 1; i < n && chases < 8; i++) {
    const [l, m, r] = [ys[i - 1], ys[i], ys[i + 1]];
    if (!ok(l) || !ok(m) || !ok(r)) continue;
    const s = m > l && m > r ? 1 : m < l && m < r ? -1 : 0;
    if (!s || Math.abs(m - mid) < scale) continue;
    if (Math.abs(m - l) + Math.abs(r - m) < 0.3 * Math.abs(m - mid)) continue;
    if (!spare()) break;
    chases++;
    const best = minimize((t) => -s * fn(t), xs[i - 1], xs[i + 1], h * 1e-10, 60);
    const peak = -best.fx;
    if (peak - s * mid > 20 * Math.abs(m - mid) || !ok(peak)) {
      if (!hasGap(xs[i - 1], xs[i + 1]))
        gaps.push({ x: dust(best.x, (hi - lo) * 1e3), kind: 'pole' });
    }
  }

  // Jumps: steps much larger than their neighbors.
  const diffs = ys.slice(1).map((y, i) => Math.abs(y - ys[i]));
  const order = diffs
    .map((_, i) => i)
    .filter((i) => {
      const d = diffs[i];
      if (!ok(d) || d <= 1e-3 * scale) return false;
      const l = ok(diffs[i - 1]) ? diffs[i - 1] : 0;
      const r = ok(diffs[i + 1]) ? diffs[i + 1] : 0;
      return d > 4 * Math.max(l, r) && !hasGap(xs[i], xs[i + 1]);
    })
    .sort((p, q) => diffs[q] - diffs[p]);
  for (const i of order.slice(0, 16)) {
    if (!spare()) break;
    const g = chase(fn, xs[i], ys[i], xs[i + 1], ys[i + 1], scale);
    if (g && !meter.spent) {
      const r = Number(g.x.toPrecision(10));
      gaps.push({ x: r >= xs[i] && r <= xs[i + 1] ? dust(r, (hi - lo) * 100) : g.x, kind: g.kind });
    }
  }
  gaps.sort((p, q) => p.x - q.x);

  // Split into drawable pieces.
  const pieces: Pt[][] = [];
  let cur: Pt[] = [];
  const close = () => {
    if (cur.length) pieces.push(cur);
    cur = [];
  };
  let edges = 0;
  const rim = (good: number, bad: number): Pt | null => {
    if (edges++ > 16 || !spare()) return null;
    const e = edge(fn, good, bad, 30);
    return meter.spent ? null : e;
  };
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const [x, y] = [xs[i], ys[i]];
    if (i > 0) {
      const [px, py] = [xs[i - 1], ys[i - 1]];
      while (k < gaps.length && gaps[k].x < px) k++;
      if (ok(py) && ok(y)) {
        if (k < gaps.length && gaps[k].x <= x) {
          const g = gaps[k];
          const d = h * 1e-3;
          const [a, b] = [Math.max(px, g.x - d), Math.min(x, g.x + d)];
          if (g.kind === 'pole') {
            for (const f of [0.3, 0.1, 0.03, 0.01]) {
              const t = g.x - f * h;
              if (t > px && spare()) {
                const v = fn(t);
                if (ok(v)) cur.push([t, v]);
              }
            }
            close();
            for (const f of [0.01, 0.03, 0.1, 0.3]) {
              const t = g.x + f * h;
              if (t < x && spare()) {
                const v = fn(t);
                if (ok(v)) cur.push([t, v]);
              }
            }
          } else {
            const va = spare() ? fn(a) : NaN;
            if (ok(va) && a > px) cur.push([a, va]);
            close();
            const vb = spare() ? fn(b) : NaN;
            if (ok(vb) && b < x) cur.push([b, vb]);
          }
        }
      } else if (ok(py)) {
        const e = rim(px, x);
        if (e && e[0] > px) cur.push(e);
        close();
      } else if (ok(y)) {
        const e = rim(x, px);
        if (e && e[0] < x) cur.push(e);
      }
    }
    if (ok(y)) cur.push([x, y]);
  }
  close();

  const turns = extrema
    ? findTurns(fn, xs, ys, 12, meter, floor, terms).filter(
        (t) => !gaps.some((g) => Math.abs(g.x - t.x) <= 1.5 * h),
      )
    : [];
  return { xs, ys, pieces, gaps, roots: scan.roots, turns, flat: scan.flat, cut: scan.cut };
}

/** A vertical window that keeps the body of the curves in view. */
export function windowOf(all: Traced[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const t of all) {
    const ys = t.ys.filter(ok);
    if (!ys.length) continue;
    let a = Math.min(...ys);
    let b = Math.max(...ys);
    const wild =
      t.gaps.some((g) => g.kind === 'pole') || t.ys.some((y) => Math.abs(y) === Infinity);
    if (wild && ys.length > 10) {
      const [q1, q3] = [quantile(ys, 0.15), quantile(ys, 0.85)];
      const w = q3 - q1 || Math.abs(q1) || 1;
      a = Math.max(a, q1 - 1.2 * w);
      b = Math.min(b, q3 + 1.2 * w);
    }
    lo = Math.min(lo, a);
    hi = Math.max(hi, b);
  }
  if (!(hi >= lo)) return [-1, 1];
  const w = hi - lo;
  if (w <= 1e-12 * Math.max(Math.abs(lo), Math.abs(hi))) {
    const pad = Math.abs(lo) * 0.1 || 1;
    return [lo - pad, hi + pad];
  }
  // Take in the x axis when it is close.
  if (lo > 0 && lo < w) lo = 0;
  if (hi < 0 && -hi < w) hi = 0;
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}
