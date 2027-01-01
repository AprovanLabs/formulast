// Additive ETS models in the error-correction form of Hyndman and Athanasopoulos, FPP3 ch. 8.

export type Trend = 'none' | 'add' | 'damped';
export interface Shape {
  trend: Trend;
  /** Seasonal period, or 0 for none. */
  m: number;
}
export interface Params {
  alpha: number;
  beta: number;
  gamma: number;
  phi: number;
}
export interface State {
  level: number;
  slope: number;
  /** Seasonal effects for the next m periods, in order. */
  season: number[];
}
export interface Fitted extends Shape, Params {
  start: State;
  end: State;
  fitted: number[];
  sse: number;
  /** Smoothing parameters and initial states estimated. */
  count: number;
  converged: boolean;
}

export const paramCount = ({ trend, m }: Shape) =>
  2 + (trend === 'none' ? 0 : 2) + (trend === 'damped' ? 1 : 0) + (m ? m : 0);

const LO = 0.0001;
const HI = 0.9999;
export const PHI_LO = 0.8;
export const PHI_HI = 0.98;

/** Runs the filter, writing one-step errors. With `y` null every observation is zero. */
function filter(
  y: Float64Array | null,
  n: number,
  p: Params,
  l0: number,
  b0: number,
  s0: ArrayLike<number>,
  out: Float64Array,
): State {
  const a = p.alpha;
  const b = p.beta;
  const g = p.gamma;
  const phi = p.phi;
  const m = s0.length;
  const sea = Float64Array.from(s0);
  let l = l0;
  let s = b0;
  let j = 0;
  for (let t = 0; t < n; t++) {
    s *= phi;
    const base = l + s;
    const e = (y === null ? 0 : y[t]) - base - (m ? sea[j] : 0);
    out[t] = e;
    l = base + a * e;
    s += b * e;
    if (m) {
      sea[j] += g * e;
      if (++j === m) j = 0;
    }
  }
  return { level: l, slope: s, season: Array.from({ length: m }, (_, i) => sea[(j + i) % m]) };
}

/** Solves a small symmetric positive system by Cholesky, with a touch of ridge for safety. */
function solveSpd(A: Float64Array, rhs: Float64Array, k: number): Float64Array {
  const L = A;
  for (let i = 0; i < k; i++) L[i * k + i] = L[i * k + i] * (1 + 1e-10) + 1e-12;
  for (let i = 0; i < k; i++) {
    for (let j = 0; j <= i; j++) {
      let v = L[i * k + j];
      for (let q = 0; q < j; q++) v -= L[i * k + q] * L[j * k + q];
      L[i * k + j] = i === j ? Math.sqrt(Math.max(v, 1e-14)) : v / L[j * k + j];
    }
  }
  const x = rhs.slice();
  for (let i = 0; i < k; i++) {
    let v = x[i];
    for (let q = 0; q < i; q++) v -= L[i * k + q] * x[q];
    x[i] = v / L[i * k + i];
  }
  for (let i = k - 1; i >= 0; i--) {
    let v = x[i];
    for (let q = i + 1; q < k; q++) v -= L[q * k + i] * x[q];
    x[i] = v / L[i * k + i];
  }
  return x;
}

/** Additive seasonal pattern from a classical decomposition. */
export function seasonalPattern(y: ArrayLike<number>, m: number): number[] {
  const n = y.length;
  const half = Math.floor(m / 2);
  const edge = m % 2 === 0 ? 0.5 : 1;
  const sum = new Array<number>(m).fill(0);
  const cnt = new Array<number>(m).fill(0);
  for (let t = half; t < n - half; t++) {
    let avg = 0;
    for (let i = -half; i <= half; i++) avg += y[t + i] * (i === half || i === -half ? edge : 1);
    sum[t % m] += y[t] - avg / m;
    cnt[t % m]++;
  }
  const pat = sum.map((v, i) => v / cnt[i]);
  const mid = pat.reduce((a, b) => a + b, 0) / m;
  return pat.map((v) => v - mid);
}

/**
 * Sum of squared errors with the best initial level and slope, for a fixed seasonal pattern.
 * Errors are linear in the initial states, so one pass tracks the data and the response to
 * each initial state together.
 */
function quick(y: Float64Array, p: Params, trend: boolean, pat: Float64Array, w: Float64Array) {
  const n = y.length;
  const a = p.alpha;
  const b = p.beta;
  const g = p.gamma;
  const phi = p.phi;
  const m = pat.length;
  let rr = 0;
  let ll = 0;
  let lr = 0;
  let bb = 0;
  let lb = 0;
  let br = 0;
  // Three filters side by side: data (0), unit level (1), unit slope (2).
  let l0 = 0;
  let s0 = 0;
  let l1 = 1;
  let s1 = 0;
  let l2 = 0;
  let s2 = 1;
  if (m) {
    for (let i = 0; i < m; i++) {
      w[i] = pat[i];
      w[m + i] = 0;
      w[2 * m + i] = 0;
    }
  }
  let j = 0;
  for (let t = 0; t < n; t++) {
    s0 *= phi;
    s1 *= phi;
    l0 += s0;
    l1 += s1;
    let e0 = y[t] - l0;
    let e1 = l1;
    if (m) {
      e0 -= w[j];
      e1 += w[m + j];
      w[j] += g * e0;
      w[m + j] -= g * e1;
    }
    l0 += a * e0;
    s0 += b * e0;
    l1 -= a * e1;
    s1 -= b * e1;
    rr += e0 * e0;
    ll += e1 * e1;
    lr += e1 * e0;
    if (trend) {
      s2 *= phi;
      l2 += s2;
      let e2 = l2;
      if (m) {
        e2 += w[2 * m + j];
        w[2 * m + j] -= g * e2;
      }
      l2 -= a * e2;
      s2 -= b * e2;
      bb += e2 * e2;
      lb += e1 * e2;
      br += e2 * e0;
    }
    if (m && ++j === m) j = 0;
  }
  let gain = (lr * lr) / ll;
  if (trend) {
    const det = bb - (lb * lb) / ll;
    const r = br - (lb * lr) / ll;
    if (det > 1e-12 * bb) gain += (r * r) / det;
  }
  return Math.max(0, rr - gain);
}

/** Exact least squares over every initial state. Seasonal effects sum to zero. */
function exact(y: Float64Array, shape: Shape, p: Params): { start: State; sse: number } {
  const n = y.length;
  const m = shape.m;
  const zero = new Float64Array(m);
  const r0 = new Float64Array(n);
  filter(y, n, p, 0, 0, zero, r0);
  const base = [new Float64Array(n)];
  filter(null, n, p, -1, 0, zero, base[0]);
  if (shape.trend !== 'none') {
    base.push(new Float64Array(n));
    filter(null, n, p, 0, -1, zero, base[1]);
  }
  const k0 = base.length;
  const dot = (u: Float64Array, v: Float64Array, lag = 0) => {
    let s = 0;
    for (let t = lag; t < n; t++) s += u[t - lag] * v[t];
    return s;
  };
  let rr = dot(r0, r0);
  const K = k0 + m;
  const G = new Float64Array(K * K);
  const c = new Float64Array(K);
  for (let i = 0; i < k0; i++) {
    c[i] = dot(base[i], r0);
    for (let j = 0; j <= i; j++) G[i * K + j] = G[j * K + i] = dot(base[i], base[j]);
  }
  if (m) {
    // The response to season j is the response to season 0 delayed by j periods.
    const h = new Float64Array(n);
    const one = new Float64Array(m);
    one[0] = -1;
    filter(null, n, p, 0, 0, one, h);
    for (let j = 0; j < m; j++) {
      c[k0 + j] = dot(h, r0, j);
      for (let i = 0; i < k0; i++) G[(k0 + j) * K + i] = G[i * K + k0 + j] = dot(h, base[i], j);
    }
    for (let d = 0; d < m; d++) {
      // G[j][j+d] = Σ_{u < n−j−d} h[u]·h[u+d], filled from one running sum.
      let s = 0;
      let u = 0;
      for (let j = m - 1 - d; j >= 0; j--) {
        const stop = n - j - d;
        for (; u < stop; u++) s += h[u] * h[u + d];
        G[(k0 + j) * K + k0 + j + d] = G[(k0 + j + d) * K + k0 + j] = s;
      }
    }
  }
  // Drop the last season and express the others as contrasts against it.
  const k = m ? K - 1 : K;
  const A = new Float64Array(k * k);
  const rhs = new Float64Array(k);
  const z = K - 1;
  for (let i = 0; i < k; i++) {
    rhs[i] = c[i] - (i >= k0 ? c[z] : 0);
    for (let j = 0; j <= i; j++) {
      let v = G[i * K + j];
      if (i >= k0) v -= G[z * K + j];
      if (j >= k0) v += G[z * K + z] - G[i * K + z];
      A[i * k + j] = v;
    }
  }
  const w = solveSpd(A, rhs, k);
  for (let i = 0; i < k; i++) rr -= w[i] * rhs[i];
  const season: number[] = [];
  let total = 0;
  for (let j = 0; j < m - 1; j++) {
    season.push(w[k0 + j]);
    total += w[k0 + j];
  }
  if (m) season.push(-total);
  return { start: { level: w[0], slope: k0 > 1 ? w[1] : 0, season }, sse: Math.max(0, rr) };
}

/** Nelder–Mead inside the unit box, stopping after `limit` evaluations. */
function minimize(
  f: (x: number[]) => number,
  x0: number[],
  f0: number,
  limit: number,
  size: number,
) {
  const d = x0.length;
  let used = 0;
  const at = (x: number[]) => {
    used++;
    for (let i = 0; i < d; i++) x[i] = Math.min(1, Math.max(0, x[i]));
    return { x, f: f(x) };
  };
  let pts = [{ x: x0, f: f0 }];
  for (let i = 0; i < d; i++) {
    const x = x0.slice();
    x[i] += x[i] + size > 1 ? -size : size;
    pts.push(at(x));
  }
  let converged = false;
  while (used < limit) {
    pts.sort((a, b) => a.f - b.f);
    const best = pts[0];
    const worst = pts[d];
    let width = 0;
    for (let q = 1; q <= d; q++)
      for (let i = 0; i < d; i++) width = Math.max(width, Math.abs(pts[q].x[i] - best.x[i]));
    if (
      width < 1e-3 ||
      (width < 0.05 && worst.f - best.f <= 1e-6 * Math.abs(best.f)) ||
      (used > 30 && worst.f - best.f <= 1e-7 * Math.abs(best.f))
    ) {
      converged = true;
      break;
    }
    const mid = new Array<number>(d).fill(0);
    for (let q = 0; q < d; q++) for (let i = 0; i < d; i++) mid[i] += pts[q].x[i] / d;
    const toward = (s: number) => at(mid.map((c, i) => c + s * (worst.x[i] - c)));
    const r = toward(-1);
    if (r.f < best.f) {
      const e = toward(-2);
      pts[d] = e.f < r.f ? e : r;
    } else if (r.f < pts[d - 1].f) pts[d] = r;
    else {
      const c = r.f < worst.f ? toward(-0.5) : toward(0.5);
      if (c.f < Math.min(r.f, worst.f)) pts[d] = c;
      else
        pts = pts.map((q, i) => (i ? at(q.x.map((v, j) => best.x[j] + 0.5 * (v - best.x[j]))) : q));
    }
  }
  pts.sort((a, b) => a.f - b.f);
  // Running out of steps on a flat surface still counts as settled.
  if (!converged && pts[d].f - pts[0].f <= 1e-3 * Math.abs(pts[0].f)) converged = true;
  return { x: pts[0].x, f: pts[0].f, converged };
}

export type Fixed = Partial<Params>;

export interface Search {
  shape: Shape;
  x: number[];
  score: number;
  converged: boolean;
  decode: (x: number[]) => Params;
}

const NONE = new Float64Array(0);

/** Searches smoothing parameters with a fixed seasonal pattern. */
export function search(
  y: Float64Array,
  shape: Shape,
  pattern: number[] | null,
  fixed: Fixed,
  budget: number,
  from?: number[],
  hint?: Params,
): Search {
  const { trend, m } = shape;
  const pat = m && pattern ? Float64Array.from(pattern) : NONE;
  const w = new Float64Array(3 * m);
  const span = HI - LO;
  // Free coordinates in [0, 1]: α, β/α, γ/(1−α), φ.
  const free: number[] = [];
  if (fixed.alpha === undefined) free.push(0);
  if (trend !== 'none' && fixed.beta === undefined) free.push(1);
  if (m && fixed.gamma === undefined) free.push(2);
  if (trend === 'damped' && fixed.phi === undefined) free.push(3);
  const decode = (x: number[]): Params => {
    const u = [0, 0, 0, 0];
    for (let i = 0; i < free.length; i++) u[free[i]] = x[i];
    const alpha = fixed.alpha ?? LO + span * u[0];
    return {
      alpha,
      beta: trend === 'none' ? 0 : (fixed.beta ?? alpha * (LO + span * u[1])),
      gamma: m ? (fixed.gamma ?? (1 - alpha) * (LO + span * u[2])) : 0,
      phi: trend === 'damped' ? (fixed.phi ?? PHI_LO + (PHI_HI - PHI_LO) * u[3]) : 1,
    };
  };
  const obj = (x: number[]) => quick(y, decode(x), trend !== 'none', pat, w);
  const done = (r: { x: number[]; f: number; converged: boolean }): Search => ({
    shape,
    x: r.x,
    score: r.f,
    converged: r.converged,
    decode,
  });
  if (!free.length) return done({ x: [], f: obj([]), converged: true });
  if (from) return done(minimize(obj, from, obj(from), budget, 0.06));

  const starts: { x: number[]; f: number }[] = [];
  const add = (u: number[]) => {
    const x = free.map((c) => Math.min(1, Math.max(0, u[c])));
    starts.push({ x, f: obj(x) });
  };
  const alphas = free.includes(0) ? [0, 0.1, 0.25, 0.45, 0.7, 0.95] : [0];
  const betas = free.includes(1) ? [0.02, 0.3] : [0];
  for (const a of alphas) for (const b of betas) add([a, b, 0.1, 0.7]);
  if (free.includes(3)) for (const a of alphas.slice(0, 3)) add([a, 0.02, 0.1, 1]);
  if (hint) {
    const u = [hint.alpha, hint.beta / hint.alpha, hint.gamma / (1 - hint.alpha), 0.95];
    add(u);
  }
  starts.sort((p, q) => p.f - q.f);
  const far = starts.find((o) => Math.abs(o.x[0] - starts[0].x[0]) > 0.3);
  let best = minimize(obj, starts[0].x, starts[0].f, far ? Math.ceil(budget * 0.65) : budget, 0.15);
  if (far) {
    const r = minimize(obj, far.x, far.f, Math.ceil(budget * 0.35), 0.15);
    if (r.f < best.f) best = r;
  }
  return done(best);
}

/** Fits every initial state exactly at the parameters found. */
export function finish(y: Float64Array, s: Search, polish = 0): Fitted {
  let { x, converged } = s;
  let best = exact(y, s.shape, s.decode(x));
  if (polish && x.length) {
    const r = minimize((v) => exact(y, s.shape, s.decode(v)).sse, x, best.sse, polish, 0.05);
    if (r.f < best.sse) {
      x = r.x;
      best = exact(y, s.shape, s.decode(x));
    }
    converged = converged || r.converged;
  }
  const p = s.decode(x);
  const n = y.length;
  const err = new Float64Array(n);
  const { start } = best;
  const end = filter(y, n, p, start.level, start.slope, start.season, err);
  const fitted: number[] = [];
  let sse = 0;
  for (let t = 0; t < n; t++) {
    fitted.push(y[t] - err[t]);
    sse += err[t] * err[t];
  }
  return { ...s.shape, ...p, start, end, fitted, sse, count: paramCount(s.shape), converged };
}

/**
 * Point forecasts and σ_h²/σ². Summing the squared impulse weights c_j = α + β·φ_j + γ·d_j
 * gives the closed forms in FPP3 Table 8.7.
 */
export function forecast(f: Fitted, h: number) {
  const mean: number[] = [];
  const scale: number[] = [];
  let damp = 0;
  let w = 1;
  let v = 1;
  for (let i = 1; i <= h; i++) {
    w *= f.phi;
    damp += w;
    mean.push(f.end.level + damp * f.end.slope + (f.m ? f.end.season[(i - 1) % f.m] : 0));
    scale.push(v);
    const c = f.alpha + f.beta * damp + (f.m && i % f.m === 0 ? f.gamma : 0);
    v += c * c;
  }
  return { mean, scale };
}
