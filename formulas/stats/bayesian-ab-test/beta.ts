// Deterministic quadrature over independent Beta posteriors.
// Everything is integrated in log-odds z = ln(x / (1 − x)), where every Beta density is
// smooth and bell-shaped, even when a shape parameter is below 1.

const Q = 6;
// Six-point Gauss–Legendre rule on [−1, 1].
const GX = [
  -0.932469514203152, -0.661209386466264, -0.238619186083197, 0.238619186083197, 0.661209386466264,
  0.932469514203152,
];
const GW = [
  0.17132449237917, 0.360761573048139, 0.467913934572691, 0.467913934572691, 0.360761573048139,
  0.17132449237917,
];
// biome-ignore format: matrix
const ANTI = [0.1705032313863, 0.36525185044918, 0.43783782780881, 0.03007610676388, -0.0044902774010432, 0.00082126099286935, 0.03543368918328, -0.15058580069669, 0.61515211151341, 0.61515211151341, -0.15058580069669, 0.03543368918328, -0.018999918304868, 0.11387149349276, -1.2889829221422, 1.2889829221422, -0.11387149349276, 0.018999918304868, -0.23445188184805, 0.93928927498796, -0.70483739313992, -0.70483739313992, 0.93928927498796, -0.23445188184805, 0.18857336213967, -1.0654218930646, 2.2153627021032, -2.2153627021032, 1.0654218930646, -0.18857336213967, 0.28468043885435, -0.60832268776721, 0.32364224891286, 0.32364224891286, -0.60832268776721, 0.28468043885435, -0.25441442903152, 0.76667933564674, -1.1302606404835, 1.1302606404835, -0.76667933564674, 0.25441442903152];

/** Log-density drop that bounds each posterior's support. */
const DROP = 26;
/** Panel width in local scales. */
const SPAN = 1.8;
const MAX_PANELS = 400;

export const logistic = (z: number) =>
  z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));

/** ln(1 + p·(e^d − 1)) − p·d, for p ≤ 1/2. */
function bend(p: number, d: number): number {
  if (d > -0.02 && d < 0.02) {
    const q = 1 - p;
    const v = p * q;
    return (
      v *
      d *
      d *
      (0.5 + d * ((q - p) / 6 + d * ((1 - 6 * v) / 24 + (d * (q - p) * (1 - 12 * v)) / 120)))
    );
  }
  if (d > 30) {
    const t = Math.log(p) + d;
    return (t > 30 ? t : Math.log(1 - p + Math.exp(t))) - p * d;
  }
  return Math.log1p(p * Math.expm1(d)) - p * d;
}

export interface Post {
  a: number;
  b: number;
  mean: number;
  z0: number;
  x0: number;
  y0: number;
  scale: number;
  lo: number;
  hi: number;
}

/** Log density in z relative to its peak. */
function logG(P: Post, z: number) {
  const d = z - P.z0;
  const n = P.a + P.b;
  return -n * (P.x0 <= 0.5 ? bend(P.x0, d) : bend(P.y0, -d));
}

function edge(P: Post, dir: number) {
  let inner = 0;
  let outer = P.scale * 4;
  for (let i = 0; i < 60 && logG(P, P.z0 + dir * outer) > -DROP; i++) {
    inner = outer;
    outer *= 1.6;
  }
  for (let i = 0; i < 12; i++) {
    const m = (inner + outer) / 2;
    if (logG(P, P.z0 + dir * m) > -DROP) inner = m;
    else outer = m;
  }
  return P.z0 + dir * outer;
}

export function post(a: number, b: number): Post {
  const n = a + b;
  const P: Post = {
    a,
    b,
    mean: a / n,
    z0: Math.log(a / b),
    x0: a / n,
    y0: b / n,
    scale: Math.sqrt(n / (a * b)),
    lo: 0,
    hi: 0,
  };
  P.lo = edge(P, -1);
  P.hi = edge(P, 1);
  return P;
}

/** Distance in z over which the density changes appreciably. */
function reach(P: Post, z: number) {
  const n = P.a + P.b;
  const x = logistic(z);
  const y = logistic(-z);
  const d = z - P.z0;
  // n·(x0 − x), stable near the peak.
  const slope =
    Math.abs(d) < 1
      ? (n * P.x0 * P.y0 * Math.expm1(d)) / (1 + P.x0 * Math.expm1(d))
      : P.b * x - P.a * y;
  return 1 / Math.sqrt(n * x * y + (slope * slope) / 9);
}

interface Grid {
  /** Panel edges in z; panels[k] = [e0[k], e1[k]]. */
  e0: number[];
  e1: number[];
  z: Float64Array;
  x: Float64Array;
  y: Float64Array;
  w: Float64Array;
}

function grid(ps: Post[]): Grid {
  const e0: number[] = [];
  const e1: number[] = [];
  let z = Math.min(...ps.map((p) => p.lo));
  const end = Math.max(...ps.map((p) => p.hi));
  let span = SPAN;
  while (z < end) {
    let step = Infinity;
    let stop = end;
    for (const p of ps) {
      if (p.hi <= z) continue;
      if (p.lo > z) {
        if (p.lo < stop) stop = p.lo;
        continue;
      }
      const s = span * Math.min(reach(p, z), 1.5);
      if (s < step) step = s;
    }
    if (step === Infinity) {
      z = stop;
      continue;
    }
    // Look ahead so a panel doesn't run deep into a narrower region.
    for (const p of ps) {
      if (p.hi <= z || p.lo > z) continue;
      const ahead = Math.min(z + step, p.hi);
      const s = span * Math.min(reach(p, ahead), 1.5);
      if (s < step) step = Math.max(s, step / 3);
      if (p.z0 > z && p.z0 < ahead) step = Math.min(step, Math.max(p.z0 - z, span * p.scale * 0.5));
    }
    let next = z + step;
    if (next >= stop - 0.3 * step) next = stop;
    e0.push(z);
    e1.push(next);
    z = next;
    if (e0.length > MAX_PANELS / 2) span *= 1.05;
  }
  const N = e0.length * Q;
  const G: Grid = {
    e0,
    e1,
    z: new Float64Array(N),
    x: new Float64Array(N),
    y: new Float64Array(N),
    w: new Float64Array(N),
  };
  for (let k = 0; k < e0.length; k++) {
    const h = (e1[k] - e0[k]) / 2;
    const c = e0[k] + h;
    for (let j = 0; j < Q; j++) {
      const i = k * Q + j;
      const zz = c + h * GX[j];
      G.z[i] = zz;
      G.x[i] = logistic(zz);
      G.y[i] = logistic(-zz);
      G.w[i] = h * GW[j];
    }
  }
  return G;
}

interface Dist {
  P: Post;
  /** First and one-past-last panel with mass. */
  k0: number;
  k1: number;
  /** Mass at each node (density × weight), and CDF and survival there. */
  m: Float64Array;
  F: Float64Array;
  S: Float64Array;
  /** CDF at the left edge of each panel, survival at the right edge. */
  left: Float64Array;
  right: Float64Array;
  /** Antiderivative coefficients per panel, scaled to probability. */
  co: Float64Array;
  norm: number;
}

function poly(co: Float64Array, o: number, t: number) {
  let v = co[o + 6];
  for (let i = 5; i >= 0; i--) v = v * t + co[o + i];
  return v;
}

function dist(G: Grid, P: Post): Dist {
  const K = G.e0.length;
  const N = K * Q;
  let k0 = 0;
  while (k0 < K && G.e1[k0] <= P.lo) k0++;
  let k1 = k0;
  while (k1 < K && G.e0[k1] < P.hi) k1++;
  const m = new Float64Array(N);
  const F = new Float64Array(N);
  const S = new Float64Array(N);
  const left = new Float64Array(K + 1);
  const right = new Float64Array(K + 1);
  const co = new Float64Array(7 * K);
  const mass = new Float64Array(K);
  const g = new Float64Array(Q);
  let total = 0;
  for (let k = k0; k < k1; k++) {
    const h = (G.e1[k] - G.e0[k]) / 2;
    let s = 0;
    for (let j = 0; j < Q; j++) {
      g[j] = h * Math.exp(logG(P, G.z[k * Q + j]));
      m[k * Q + j] = g[j] * GW[j];
      s += g[j] * GW[j];
    }
    mass[k] = s;
    total += s;
    for (let r = 0; r < 7; r++) {
      let c = 0;
      for (let j = 0; j < Q; j++) c += ANTI[r * Q + j] * g[j];
      co[7 * k + r] = c;
    }
  }
  const inv = 1 / total;
  for (let i = 7 * k0; i < 7 * k1; i++) co[i] *= inv;
  let acc = 0;
  for (let k = 0; k < K; k++) {
    left[k] = acc;
    mass[k] *= inv;
    acc += mass[k];
  }
  left[K] = 1;
  acc = 0;
  for (let k = K - 1; k >= 0; k--) {
    right[k] = acc;
    acc += mass[k];
  }
  for (let k = 0; k < K; k++) {
    for (let j = 0; j < Q; j++) {
      const i = k * Q + j;
      if (k < k0) {
        S[i] = 1;
      } else if (k >= k1) {
        F[i] = 1;
      } else {
        m[i] *= inv;
        const part = Math.min(mass[k], Math.max(0, poly(co, 7 * k, GX[j])));
        F[i] = Math.min(1, left[k] + part);
        S[i] = Math.min(1, right[k] + mass[k] - part);
      }
    }
  }
  return { P, k0, k1, m, F, S, left, right, co, norm: inv };
}

/** Panel found by the last `cdfAt`, so ascending lookups stay linear. */
const cursor = { k: 0 };

/** CDF (or survival) at z, searching forward from panel `from`. */
function cdfAt(G: Grid, D: Dist, z: number, upper: boolean, from: number) {
  let k = Math.max(from, D.k0);
  while (k < D.k1 && G.e1[k] < z) k++;
  cursor.k = k;
  if (k >= D.k1) return upper ? 0 : 1;
  if (z <= G.e0[k]) return upper ? (k === D.k0 ? 1 : D.right[k - 1]) : D.left[k];
  const h = (G.e1[k] - G.e0[k]) / 2;
  const mass = D.left[k + 1] - D.left[k];
  const part = Math.min(mass, Math.max(0, poly(D.co, 7 * k, (z - G.e0[k]) / h - 1)));
  return upper ? D.right[k] + mass - part : D.left[k] + part;
}

/** z at which the lower (or upper) tail holds probability q. */
function quantileZ(G: Grid, D: Dist, q: number, upper: boolean) {
  let k = D.k0;
  if (upper) {
    k = D.k1 - 1;
    while (k > D.k0 && D.right[k - 1] < q) k--;
  } else while (k < D.k1 - 1 && D.left[k + 1] < q) k++;
  const mass = D.left[k + 1] - D.left[k];
  const target = upper ? mass - (q - D.right[k]) : q - D.left[k];
  let lo = -1;
  let hi = 1;
  for (let i = 0; i < 36; i++) {
    const t = (lo + hi) / 2;
    if (poly(D.co, 7 * k, t) < target) lo = t;
    else hi = t;
  }
  const h = (G.e1[k] - G.e0[k]) / 2;
  return G.e0[k] + h * (1 + (lo + hi) / 2);
}

/** ln(logistic(z)), accurate near 1. */
const logX = (z: number) => (z > 0 ? -Math.log1p(Math.exp(-z)) : z - Math.log1p(Math.exp(z)));

/** Spread of a posterior in ln(rate). */
const spread = (P: Post) => P.scale * P.y0;

/** P(θ_i < e^l·θ_c), or its complement when `upper`. Integrates over the narrower posterior. */
function ratioCdf(G: Grid, I: Dist, C: Dist, l: number, upper: boolean) {
  const outer = spread(I.P) >= spread(C.P);
  const O = outer ? C : I;
  const D = outer ? I : C;
  // Whether a threshold beyond D's support counts in full.
  const above = outer !== upper;
  const lf = outer ? l : -l;
  const f = Math.exp(lf);
  const g = Math.expm1(lf);
  // Beyond this z the scaled rate passes 1 and the integrand is constant.
  const kink = g > 0 ? -Math.log(g) : Infinity;
  let s = 0;
  let k = 0;
  // Where D's support lands on O's axis.
  const back = (z: number) => {
    const x = logistic(z) / f;
    const y = logistic(-z) / f + g / f;
    return y <= 0 ? Infinity : Math.log(x) - Math.log(y);
  };
  const before = back(D.P.lo) - 1e-9;
  const after = back(D.P.hi) + 1e-9;
  const inner = (x: number, y0: number) => {
    const y = y0 * f - g;
    if (y <= 0) return above ? 1 : 0;
    const z = Math.log(x * f) - Math.log(y);
    if (z >= D.P.hi) return above ? 1 : 0;
    if (z <= D.P.lo) return above ? 0 : 1;
    const v = cdfAt(G, D, z, !above, k);
    k = cursor.k;
    return v;
  };
  for (let q = O.k0; q < O.k1; q++) {
    if (G.e1[q] <= kink) {
      const mass = O.left[q + 1] - O.left[q];
      // Whole panels outside the overlap contribute all or nothing.
      if (G.e1[q] <= before) {
        if (!above) s += mass;
        continue;
      }
      if (G.e0[q] >= after) {
        if (above) s += mass;
        continue;
      }
      for (let i = q * Q; i < q * Q + Q; i++) s += O.m[i] * inner(G.x[i], G.y[i]);
      continue;
    }
    if (G.e0[q] < kink) {
      const h = (kink - G.e0[q]) / 2;
      for (let j = 0; j < Q; j++) {
        const z = G.e0[q] + h * (1 + GX[j]);
        s += h * GW[j] * O.norm * Math.exp(logG(O.P, z)) * inner(logistic(z), logistic(-z));
      }
    }
    if (above) s += cdfAt(G, O, Math.max(kink, G.e0[q]), true, q);
    break;
  }
  return s;
}

/** Ratio θ_i / θ_c with probability `tail` below it, or above it when `upper`. */
function ratioQuantile(G: Grid, I: Dist, C: Dist, tail: number, upper: boolean) {
  // `at` grows with t, the log ratio measured away from the tail.
  const dir = upper ? -1 : 1;
  const at = (t: number) => ratioCdf(G, I, C, dir * t, upper) - tail;
  // Start from the marginal quantiles, then widen until the root is inside.
  const guess = dir * (logX(quantileZ(G, I, tail, upper)) - logX(quantileZ(G, C, tail, !upper)));
  const width = Math.hypot(spread(I.P), spread(C.P));
  let a = guess - width;
  let b = guess + width;
  let fa = at(a);
  let fb = at(b);
  let grow = width;
  for (let i = 0; i < 40 && fa > 0; i++) {
    b = a;
    fb = fa;
    grow *= 2;
    a -= grow;
    fa = at(a);
  }
  grow = width;
  for (let i = 0; i < 40 && fb < 0; i++) {
    a = b;
    fa = fb;
    grow *= 2;
    b += grow;
    fb = at(b);
  }
  // Illinois regula falsi on the square root of the tail chance, which is closer to a line.
  // A bracket that stops shrinking is halved, so the search always ends.
  const root = Math.sqrt(tail);
  const lin = (v: number) => Math.sqrt(Math.max(0, v + tail)) - root;
  const tol = Math.min(2e-6, 1e-3 * tail);
  let ga = lin(fa);
  let gb = lin(fb);
  let side = 0;
  let slow = 0;
  let c = (a + b) / 2;
  for (let i = 0; i < 80; i++) {
    c = slow >= 3 || gb === ga ? (a + b) / 2 : (a * gb - b * ga) / (gb - ga);
    if (!(c > a && c < b)) c = (a + b) / 2;
    const fc = at(c);
    if (Math.abs(fc) < tol || b - a < 1e-5 * width) break;
    const span = b - a;
    if (fc > 0) {
      b = c;
      gb = lin(fc);
      if (side === 1) ga /= 2;
      side = 1;
    } else {
      a = c;
      ga = lin(fc);
      if (side === -1) gb /= 2;
      side = -1;
    }
    slow = b - a > 0.7 * span ? slow + 1 : 0;
  }
  return Math.exp(dir * c);
}

export interface Result {
  mean: number;
  low: number;
  high: number;
  best: number;
  loss: number;
  beats: number;
  ratioLow: number;
  ratioHigh: number;
}

/** Compares posteriors; the first is the control. `lower` makes the smallest rate best. */
export function compare(ps: Post[], tail: number, lower: boolean): Result[] {
  const G = grid(ps);
  const D = ps.map((p) => dist(G, p));
  const V = ps.length;
  const K = G.e0.length;
  // `worse[v]` is the chance that v does worse than a given rate; `better[v]` that it does better.
  const worse = D.map((d) => (lower ? d.S : d.F));
  const better = D.map((d) => (lower ? d.F : d.S));
  const best = new Float64Array(V);
  const loss = new Float64Array(V);
  const beats = new Float64Array(V);
  // Prefix products of `worse`, and the chance that some earlier variant is better.
  const pre = new Float64Array(V + 1);
  const any = new Float64Array(V + 1);
  pre[0] = 1;
  const N = K * Q;
  for (let i = 0; i < N; i++) {
    for (let v = 0; v < V; v++) {
      pre[v + 1] = pre[v] * worse[v][i];
      any[v + 1] = any[v] + pre[v] * better[v][i];
    }
    const dx = G.w[i] * G.x[i] * G.y[i];
    let suf = 1;
    let rest = 0;
    for (let v = V - 1; v >= 0; v--) {
      const w = worse[v][i];
      best[v] += D[v].m[i] * pre[v] * suf;
      // E[best of all] − E[v] = ∫ P(v is worse than t and some other is better) dt.
      loss[v] += dx * w * (any[v] + pre[v] * rest);
      rest += suf * better[v][i];
      suf *= w;
      if (v > 0) beats[v] += D[v].m[i] * worse[0][i];
    }
  }
  // Gaps between panels, where every CDF is 0 or 1.
  for (let k = 1; k < K; k++) {
    if (G.e0[k] <= G.e1[k - 1]) continue;
    const width =
      G.e0[k] > 0
        ? logistic(-G.e1[k - 1]) - logistic(-G.e0[k])
        : logistic(G.e0[k]) - logistic(G.e1[k - 1]);
    for (let v = 0; v < V; v++) if (lower ? D[v].k0 >= k : D[v].k1 <= k) loss[v] += width;
  }
  let total = 0;
  for (let v = 0; v < V; v++) total += best[v];
  return D.map((d, v) => ({
    mean: d.P.mean,
    low: logistic(quantileZ(G, d, tail, false)),
    high: logistic(quantileZ(G, d, tail, true)),
    best: best[v] / total,
    loss: Math.max(0, loss[v]),
    beats: Math.min(1, Math.max(0, beats[v])),
    ratioLow: v ? ratioQuantile(G, d, D[0], tail, false) : 1,
    ratioHigh: v ? ratioQuantile(G, d, D[0], tail, true) : 1,
  }));
}
