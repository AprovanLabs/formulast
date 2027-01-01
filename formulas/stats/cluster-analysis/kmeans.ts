// k-means with k-means++ starts, silhouette scores, and principal components.
import type { Random } from 'formulast/lib/random';

export const MAX_STEPS = 60;

export interface Points {
  /** Row-major coordinates. */
  x: Float64Array;
  n: number;
  d: number;
}

export interface Grouping {
  k: number;
  centers: Float64Array;
  labels: Int32Array;
  inertia: number;
  steps: number;
  converged: boolean;
}

function dist2(a: Float64Array, i: number, b: Float64Array, j: number, d: number) {
  let s = 0;
  for (let t = 0; t < d; t++) {
    const e = a[i + t] - b[j + t];
    s += e * e;
  }
  return s;
}

/** k-means++: each new center is drawn in proportion to squared distance from the nearest. */
function starts({ x, n, d }: Points, k: number, rng: Random): Float64Array {
  const c = new Float64Array(k * d);
  const near = new Float64Array(n).fill(Infinity);
  let pick = Math.floor(rng.next() * n);
  for (let j = 0; j < k; j++) {
    for (let t = 0; t < d; t++) c[j * d + t] = x[pick * d + t];
    if (j === k - 1) break;
    let total = 0;
    for (let i = 0; i < n; i++) {
      const e = dist2(x, i * d, c, j * d, d);
      if (e < near[i]) near[i] = e;
      total += near[i];
    }
    let r = rng.next() * total;
    pick = -1;
    for (let i = 0; i < n; i++) {
      if (near[i] <= 0) continue;
      pick = i;
      r -= near[i];
      if (r < 0) break;
    }
    if (pick < 0) pick = Math.floor(rng.next() * n);
  }
  return c;
}

/**
 * Lloyd's iterations with Hamerly's bounds, which skip distance computations that can't
 * change an assignment. `work.left` counts down the coordinate operations allowed.
 */
function lloyd({ x, n, d }: Points, c: Float64Array, k: number, work: { left: number }): Grouping {
  const labels = new Int32Array(n).fill(-1);
  const upper = new Float64Array(n).fill(Infinity);
  const lower = new Float64Array(n);
  const half = new Float64Array(k);
  const sum = new Float64Array(k * d);
  const size = new Int32Array(k);
  const moved = new Float64Array(k);
  const cost = d + 2;
  let steps = 0;
  let converged = false;
  while (steps < MAX_STEPS && (steps === 0 || work.left > 0)) {
    steps++;
    for (let a = 0; a < k; a++) {
      let m = Infinity;
      for (let b = 0; b < k; b++) if (a !== b) m = Math.min(m, dist2(c, a * d, c, b * d, d));
      half[a] = Math.sqrt(m) / 2;
    }
    let changed = false;
    work.left -= 2 * n + k * k * cost;
    for (let i = 0; i < n; i++) {
      let own = labels[i];
      const bound = own < 0 ? -1 : Math.max(half[own], lower[i]);
      if (upper[i] <= bound) continue;
      if (own >= 0) {
        upper[i] = Math.sqrt(dist2(x, i * d, c, own * d, d));
        work.left -= cost;
        if (upper[i] <= bound) continue;
      }
      let best = Infinity;
      let next = Infinity;
      own = 0;
      for (let j = 0; j < k; j++) {
        const e = dist2(x, i * d, c, j * d, d);
        if (e < best) {
          next = best;
          best = e;
          own = j;
        } else if (e < next) next = e;
      }
      work.left -= k * cost;
      upper[i] = Math.sqrt(best);
      lower[i] = Math.sqrt(next);
      if (own !== labels[i]) {
        labels[i] = own;
        changed = true;
      }
    }
    if (!changed) {
      converged = true;
      break;
    }
    sum.fill(0);
    size.fill(0);
    for (let i = 0; i < n; i++) {
      const j = labels[i];
      size[j]++;
      for (let t = 0; t < d; t++) sum[j * d + t] += x[i * d + t];
    }
    work.left -= n * cost;
    // An emptied cluster takes the point farthest from its own center.
    for (let j = 0; j < k; j++) {
      if (size[j]) continue;
      let far = -1;
      for (let i = 0; i < n; i++)
        if (size[labels[i]] > 1 && (far < 0 || upper[i] > upper[far])) far = i;
      const from = labels[far];
      size[from]--;
      size[j] = 1;
      labels[far] = j;
      for (let t = 0; t < d; t++) {
        sum[from * d + t] -= x[far * d + t];
        sum[j * d + t] = x[far * d + t];
      }
      upper.fill(Infinity);
      lower.fill(0);
    }
    let most = 0;
    let second = 0;
    let who = 0;
    for (let j = 0; j < k; j++) {
      let m = 0;
      for (let t = 0; t < d; t++) {
        const v = sum[j * d + t] / size[j];
        const e = v - c[j * d + t];
        m += e * e;
        c[j * d + t] = v;
      }
      m = Math.sqrt(m);
      moved[j] = m;
      if (m > most) {
        second = most;
        most = m;
        who = j;
      } else if (m > second) second = m;
    }
    for (let i = 0; i < n; i++) {
      const j = labels[i];
      upper[i] += moved[j];
      lower[i] -= j === who ? second : most;
    }
  }
  let inertia = 0;
  for (let i = 0; i < n; i++) inertia += dist2(x, i * d, c, labels[i] * d, d);
  return { k, centers: c, labels, inertia, steps, converged };
}

/** The best of several k-means++ starts, stopping early when the work runs out. */
export function kmeans(p: Points, k: number, runs: number, rng: Random, budget: number) {
  const work = { left: budget };
  let best: Grouping | null = null;
  let done = 0;
  while (done < runs && (done === 0 || work.left > 0)) {
    const g = lloyd(p, starts(p, k, rng), k, work);
    work.left -= p.n * (k + 1) * (p.d + 2);
    // A later start cut short by the work limit doesn't count.
    if (best && !g.converged && work.left <= 0) break;
    done++;
    if (!best || g.inertia < best.inertia * (1 - 1e-12)) best = g;
  }
  return { best: best!, done, used: budget - work.left };
}

/** Most reference rows each silhouette is measured against. */
export const REFERENCES = 100;

export interface Near {
  /** Evenly spaced rows that every row is compared with; all rows in small tables. */
  refs: Int32Array;
  /** Distances, one row of `refs.length` per point. */
  m: Float64Array;
}

export function distances({ x, n, d }: Points): Near {
  const r = Math.min(n, REFERENCES);
  const refs = new Int32Array(r);
  for (let q = 0; q < r; q++) refs[q] = Math.floor(((q + 0.5) * n) / r);
  const m = new Float64Array(n * r);
  for (let i = 0; i < n; i++)
    for (let q = r === n ? i + 1 : 0; q < r; q++) {
      const j = refs[q];
      const e = Math.sqrt(dist2(x, i * d, x, j * d, d));
      m[i * r + q] = e;
      if (r === n) m[j * r + i] = e;
    }
  return { refs, m };
}

/** Silhouette of each point. A point alone in its cluster scores 0. */
export function silhouettes({ refs, m }: Near, labels: Int32Array, k: number): Float64Array {
  const n = labels.length;
  const r = refs.length;
  const size = new Int32Array(k);
  const group = new Int32Array(r);
  const self = new Uint8Array(n);
  for (let q = 0; q < r; q++) {
    group[q] = labels[refs[q]];
    size[group[q]]++;
    self[refs[q]] = 1;
  }
  const out = new Float64Array(n);
  const acc = new Float64Array(k);
  for (let i = 0; i < n; i++) {
    const own = labels[i];
    const peers = size[own] - self[i];
    if (peers < 1) continue;
    acc.fill(0);
    const row = i * r;
    for (let q = 0; q < r; q++) acc[group[q]] += m[row + q];
    const a = acc[own] / peers;
    let b = Infinity;
    for (let c = 0; c < k; c++) if (c !== own && size[c]) b = Math.min(b, acc[c] / size[c]);
    const top = Math.max(a, b);
    out[i] = top > 0 && b < Infinity ? (b - a) / top : 0;
  }
  return out;
}

/**
 * Eigenvalues and eigenvectors (as rows) of the scatter of centered points, largest first,
 * by Jacobi rotations. Each vector's largest loading is made positive.
 */
export function components({ x, n, d }: Points) {
  const a = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  const v = Array.from({ length: d }, (_, i) => a.map((_, j): number => (i === j ? 1 : 0)));
  for (let i = 0; i < n; i++)
    for (let r = 0; r < d; r++) {
      const xr = x[i * d + r];
      for (let s = r; s < d; s++) a[r][s] += xr * x[i * d + s];
    }
  for (let r = 0; r < d; r++) for (let s = 0; s < r; s++) a[r][s] = a[s][r];
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    let diag = 0;
    for (let r = 0; r < d; r++) {
      diag += a[r][r] * a[r][r];
      for (let s = r + 1; s < d; s++) off += a[r][s] * a[r][s];
    }
    if (off <= diag * 1e-30) break;
    for (let p = 0; p < d; p++)
      for (let q = p + 1; q < d; q++) {
        const apq = a[p][q];
        if (apq === 0) continue;
        const th = (a[q][q] - a[p][p]) / (2 * apq);
        const t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let i = 0; i < d; i++) {
          const [u, w] = [a[i][p], a[i][q]];
          a[i][p] = c * u - s * w;
          a[i][q] = s * u + c * w;
          const [g, h] = [v[p][i], v[q][i]];
          v[p][i] = c * g - s * h;
          v[q][i] = s * g + c * h;
        }
        for (let i = 0; i < d; i++) {
          const [u, w] = [a[p][i], a[q][i]];
          a[p][i] = c * u - s * w;
          a[q][i] = s * u + c * w;
        }
      }
  }
  return a
    .map((r, i) => {
      const big = v[i].reduce((m, e) => (Math.abs(e) > Math.abs(m) ? e : m), 0);
      return { value: Math.max(0, r[i]), vector: big < 0 ? v[i].map((e) => -e) : v[i] };
    })
    .sort((l, r) => r.value - l.value);
}
