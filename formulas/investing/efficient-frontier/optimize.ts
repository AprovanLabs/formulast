// Mean-variance portfolios whose weights sum to 1 and each lie in [lo, hi].
// Every efficient portfolio minimizes ½wᵀHw − λ·μᵀw for some λ ≥ 0. A primal active-set
// method solves that, and the frontier is traced along its piecewise-linear path in λ.

export type M = number[][];

export const dot = (a: number[], b: number[]) => {
  let t = 0;
  for (let i = 0; i < a.length; i++) t += a[i] * b[i];
  return t;
};
export const mul = (a: M, x: number[]) => a.map((r) => dot(r, x));
export const quad = (a: M, x: number[]) => Math.max(0, dot(x, mul(a, x)));

export interface Problem {
  h: M;
  mu: number[];
  lo: number;
  hi: number;
  /** Active-set iterations left. */
  left: number;
  failed: boolean;
}

const TOL = 1e-11;
const FLAT = 1e-12;

/**
 * Solves R y = −r for semidefinite R by pivoted elimination. Directions without curvature
 * stay put unless the gradient pulls along them; then a ray along them is returned.
 */
function descend(R: M, r: number[]): { y: number[]; ray: boolean } {
  const m = r.length;
  const a = R.map((row) => row.slice());
  const b = r.slice();
  const done: boolean[] = new Array(m).fill(false);
  const order: number[] = [];
  for (let s = 0; s < m; s++) {
    let p = -1;
    for (let i = 0; i < m; i++) if (!done[i] && (p < 0 || a[i][i] > a[p][p])) p = i;
    if (!(a[p][p] > FLAT)) break;
    done[p] = true;
    order.push(p);
    const d = a[p][p];
    const ap = a[p];
    for (let i = 0; i < m; i++) {
      if (done[i] || a[i][p] === 0) continue;
      const f = a[i][p] / d;
      const ai = a[i];
      for (let j = 0; j < m; j++) if (!done[j]) ai[j] -= f * ap[j];
      b[i] -= f * b[p];
    }
  }
  const y: number[] = new Array(m).fill(0);
  let big = 0;
  if (order.length < m)
    for (let i = 0; i < m; i++) if (!done[i]) big = Math.max(big, Math.abs(b[i]));
  const ray = big > TOL;
  if (ray) for (let i = 0; i < m; i++) if (!done[i]) y[i] = -b[i] / big;
  for (let s = order.length - 1; s >= 0; s--) {
    const p = order[s];
    let t = ray ? 0 : -b[p];
    for (let j = 0; j < m; j++) if (j !== p) t -= a[p][j] * y[j];
    y[p] = t / a[p][p];
  }
  return { y, ray };
}

/** The step on the free assets, summing to zero, that minimizes ½dᵀHd + gᵀd. */
function stepOn(h: M, free: number[], g: number[]) {
  const p = free[0];
  const rest = free.slice(1);
  const R = rest.map((i) => rest.map((j) => h[i][j] - h[i][p] - h[p][j] + h[p][p]));
  const { y, ray } = descend(
    R,
    rest.map((i) => g[i] - g[p]),
  );
  let s = 0;
  for (const v of y) s += v;
  return { d: [-s, ...y], ray };
}

interface Point {
  w: number[];
  /** 0 free, -1 at the lower bound, 1 at the upper. */
  at: number[];
  lam: number;
}

/** Minimizes ½wᵀHw − lam·μᵀw starting from a feasible point. */
function solveAt(P: Problem, from: Point, lam: number): Point {
  const { h, mu, lo, hi } = P;
  const n = mu.length;
  const w = from.w.slice();
  const at = from.at.slice();
  // At a vertex any asset serves as the reference; a wrong pick is pinned again.
  if (!at.includes(0)) at[0] = 0;
  let idle = 0;
  while (P.left > 0) {
    P.left--;
    const free: number[] = [];
    for (let i = 0; i < n; i++) if (at[i] === 0) free.push(i);
    const g = mul(h, w).map((v, i) => v - lam * mu[i]);
    const scale = 1 + Math.abs(lam);
    if (free.length > 1) {
      const { d, ray } = stepOn(h, free, g);
      let size = 0;
      for (const v of d) size = Math.max(size, Math.abs(v));
      if (size > 1e-13) {
        let t = ray ? Infinity : 1;
        let hit = -1;
        let side = 0;
        for (let k = 0; k < free.length; k++) {
          const v = w[free[k]];
          if (d[k] < -1e-12 * size) {
            const s = Math.max(0, v - lo) / -d[k];
            if (s < t) {
              t = s;
              hit = free[k];
              side = -1;
            }
          } else if (d[k] > 1e-12 * size) {
            const s = Math.max(0, hi - v) / d[k];
            if (s < t) {
              t = s;
              hit = free[k];
              side = 1;
            }
          }
        }
        for (let k = 0; k < free.length; k++)
          w[free[k]] = Math.min(hi, Math.max(lo, w[free[k]] + t * d[k]));
        if (hit >= 0) {
          w[hit] = side < 0 ? lo : hi;
          at[hit] = side;
          idle = t * size < 1e-12 ? idle + 1 : 0;
          if (idle > 4 * n + 8) break;
          continue;
        }
        for (let i = 0; i < n; i++) g[i] = dot(h[i], w) - lam * mu[i];
      }
    }
    // Reduced costs against the free assets.
    let nu = 0;
    for (const i of free) nu += g[i];
    nu /= free.length;
    let out = -1;
    let worst = -TOL * 10 * scale;
    for (let i = 0; i < n; i++) {
      if (at[i] === 0) continue;
      const gain = at[i] < 0 ? g[i] - nu : nu - g[i];
      if (gain < worst) {
        worst = gain;
        out = i;
      }
    }
    if (out < 0) return { w, at, lam };
    at[out] = 0;
  }
  P.failed = true;
  return { w, at, lam };
}

/** The feasible portfolio with the highest return. */
export function greedy(P: Problem): number[] {
  const { mu, lo, hi } = P;
  const w = mu.map(() => lo);
  let left = 1 - lo * mu.length;
  const idx = mu.map((_, i) => i).sort((i, j) => mu[j] - mu[i] || i - j);
  for (const i of idx) {
    const add = Math.min(hi - lo, Math.max(0, left));
    w[i] += add;
    left -= add;
  }
  return w;
}

const classify = (P: Problem, w: number[]) =>
  w.map((v) => (v <= P.lo + 1e-12 ? -1 : v >= P.hi - 1e-12 ? 1 : 0));

/** One straight piece of the path: w(lam) = w + (lam − l0)·u for lam in [l0, l1]. */
export interface Piece {
  l0: number;
  l1: number;
  w: number[];
  u: number[];
}

export interface Path {
  pieces: Piece[];
  /** The highest-return portfolio, of least variance among ties. */
  end: number[];
  /** The λ at which `end` is reached. */
  lam: number;
  /** The least-variance portfolio, of highest return among ties. */
  start: number[];
}

export const along = (p: Piece, lam: number) => p.w.map((v, i) => v + (lam - p.l0) * p.u[i]);

/** Traces the efficient frontier from minimum variance to maximum return. */
export function trace(P: Problem): Path {
  const { h, mu, lo, hi } = P;
  const n = mu.length;
  const top = dot(mu, greedy(P));
  const even = mu.map(() => 1 / n);
  let cur = solveAt(P, { w: even, at: even.map(() => 0), lam: 0 }, 0);
  const pieces: Piece[] = [];
  const eps = 1e-10;

  for (let guard = 0; guard < 40 * n + 40; guard++) {
    if (P.failed || --P.left < 0) break;
    const { w, at, lam } = cur;
    const ret = dot(mu, w);
    if (ret >= top - eps) {
      return { pieces, start: pieces[0]?.w ?? w, end: w, lam };
    }
    const hw = mul(h, w);
    const g = hw.map((v, i) => v - lam * mu[i]);
    let free: number[] = [];
    for (let i = 0; i < n; i++) if (at[i] === 0) free.push(i);

    // Assets sitting on a bound that the next move pushes outward leave the free set.
    let u: number[] = new Array(n).fill(0);
    const state = at.slice();
    let ray = false;
    for (let pass = 0; pass <= n; pass++) {
      u = new Array(n).fill(0);
      ray = false;
      if (free.length > 1) {
        const s = stepOn(
          h,
          free,
          mu.map((m) => -m),
        );
        ray = s.ray;
        free.forEach((i, k) => {
          u[i] = s.d[k];
        });
      }
      let drop = -1;
      for (const i of free) {
        if ((w[i] <= lo + 1e-12 && u[i] < -1e-12) || (w[i] >= hi - 1e-12 && u[i] > 1e-12)) {
          drop = i;
          break;
        }
      }
      if (drop < 0) break;
      state[drop] = w[drop] <= lo + 1e-12 ? -1 : 1;
      free = free.filter((i) => i !== drop);
    }

    if (ray) {
      // A flat direction: move along it at this λ until a bound, then resolve.
      let t = Infinity;
      for (const i of free) {
        if (u[i] < -1e-14) t = Math.min(t, Math.max(0, w[i] - lo) / -u[i]);
        else if (u[i] > 1e-14) t = Math.min(t, Math.max(0, hi - w[i]) / u[i]);
      }
      if (!Number.isFinite(t)) break;
      const next = w.map((v, i) => Math.min(hi, Math.max(lo, v + t * u[i])));
      cur = solveAt(P, { w: next, at: classify(P, next), lam }, lam);
      continue;
    }

    const hu = mul(h, u);
    // d/dλ of the common gradient level on the free set.
    const dnu = hu[free[0]] - mu[free[0]];
    let nu = 0;
    for (const i of free) nu += g[i];
    nu /= free.length;

    let t = Infinity;
    let who = -1;
    let side = 0;
    for (let i = 0; i < n; i++) {
      let s = Infinity;
      let to = 0;
      if (state[i] === 0) {
        if (u[i] < -1e-13) {
          s = Math.max(0, w[i] - lo) / -u[i];
          to = -1;
        } else if (u[i] > 1e-13) {
          s = Math.max(0, hi - w[i]) / u[i];
          to = 1;
        }
      } else {
        const rc = g[i] - nu;
        const drc = hu[i] - mu[i] - dnu;
        if (state[i] < 0 && drc < -1e-13) s = Math.max(0, rc) / -drc;
        else if (state[i] > 0 && drc > 1e-13) s = Math.max(0, -rc) / drc;
      }
      if (s < t) {
        t = s;
        who = i;
        side = to;
      }
    }
    if (who < 0) break;
    if (t * dot(mu, u) > 1e-13) pieces.push({ l0: lam, l1: lam + t, w, u });
    const next = w.map((v, i) => Math.min(hi, Math.max(lo, v + t * u[i])));
    if (side !== 0) next[who] = side < 0 ? lo : hi;
    state[who] = side;
    cur = { w: next, at: state, lam: lam + t };
    if (!state.includes(0)) {
      // A vertex: wait until some pair can trade.
      const moved = leaveVertex(P, cur);
      if (!moved) break;
      cur = moved;
    }
  }
  if (!P.failed) P.failed = true;
  return { pieces, start: pieces[0]?.w ?? cur.w, end: cur.w, lam: cur.lam };
}

/** From a vertex, advances λ until one asset at a bound wants in against another. */
function leaveVertex(P: Problem, cur: Point): Point | null {
  const { h, mu } = P;
  const n = mu.length;
  const hw = mul(h, cur.w);
  // Asset i (below its cap) takes weight from j (above its floor) once
  // (hw_i − hw_j) − λ(μ_i − μ_j) < 0.
  let best = Infinity;
  let pair: [number, number] | null = null;
  for (let i = 0; i < n; i++) {
    if (cur.at[i] >= 0) continue;
    for (let j = 0; j < n; j++) {
      if (cur.at[j] <= 0 || mu[i] - mu[j] <= 1e-12) continue;
      const l = (hw[i] - hw[j]) / (mu[i] - mu[j]);
      if (l < best) {
        best = l;
        pair = [i, j];
      }
    }
  }
  if (!pair) return null;
  const at = cur.at.slice();
  at[pair[0]] = 0;
  at[pair[1]] = 0;
  return { w: cur.w, at, lam: Math.max(cur.lam, best) };
}

/** A portfolio on the path and the λ at which it is optimal. */
export interface Choice {
  w: number[];
  lam: number;
}

/** The least-variance portfolio returning `target`, which must lie on the path. */
export function forTarget(P: Problem, path: Path, target: number): Choice {
  for (const p of path.pieces) {
    const r0 = dot(P.mu, p.w);
    const slope = dot(P.mu, p.u);
    if (slope <= 0) continue;
    const t = Math.max(0, (target - r0) / slope);
    if (t <= p.l1 - p.l0) return { w: along(p, p.l0 + t), lam: p.l0 + t };
  }
  return { w: path.end, lam: path.lam };
}

/**
 * The portfolio with the highest (μᵀw − rf)/σ. On each piece wᵀHw − λ(μ − rf)ᵀw is linear
 * in λ and is zero where the ratio peaks.
 */
export function tangency(P: Problem, path: Path, rf: number): Choice {
  const ex = P.mu.map((m) => m - rf);
  const ratio = (w: number[]) => {
    const e = dot(ex, w);
    const v = quad(P.h, w);
    return e > 0 && v > 1e-13 ? e / Math.sqrt(v) : -Infinity;
  };
  let best: Choice = { w: path.end, lam: path.lam };
  let top = ratio(path.end);
  for (const p of path.pieces) {
    const hw = mul(P.h, p.w);
    const f0 = dot(p.w, hw) - p.l0 * dot(ex, p.w);
    // f(λ) = wᵀHw − λ eᵀw, and df/dλ = uᵀHw − eᵀw.
    const slope = dot(p.u, hw) - dot(ex, p.w);
    const span = p.l1 - p.l0;
    const t = slope < 0 ? Math.min(span, Math.max(0, f0 / -slope)) : f0 <= 0 ? 0 : span;
    const w = along(p, p.l0 + t);
    const r = ratio(w);
    if (r > top) {
      top = r;
      best = { w, lam: p.l0 + t };
    }
  }
  return best;
}

/** Whether no shift of weight between two assets lowers ½wᵀHw − λμᵀw. */
export function certified(P: Problem, { w, lam }: Choice): boolean {
  let sum = 0;
  for (const v of w) {
    if (!(v >= P.lo - 1e-8 && v <= P.hi + 1e-8)) return false;
    sum += v;
  }
  if (Math.abs(sum - 1) > 1e-8) return false;
  const g = mul(P.h, w).map((v, i) => v - lam * P.mu[i]);
  let buy = Infinity;
  let sell = -Infinity;
  for (let i = 0; i < w.length; i++) {
    if (w[i] < P.hi - 1e-8) buy = Math.min(buy, g[i]);
    if (w[i] > P.lo + 1e-8) sell = Math.max(sell, g[i]);
  }
  return sell - buy <= 1e-6 * (1 + Math.abs(lam));
}
