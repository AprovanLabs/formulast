// Kaplan–Meier estimates, Greenwood intervals, and the log-rank test.

export interface Obs {
  t: number;
  event: boolean;
  w: number;
  g: number;
}

/** One distinct time of a curve. Probabilities run from 0 to 1. */
export interface Point {
  t: number;
  atRisk: number;
  events: number;
  censored: number;
  s: number;
  se: number | null;
  lo: number | null;
  hi: number | null;
}

export type Interval = 'loglog' | 'log' | 'plain';

function bounds(s: number, v: number, z: number, how: Interval): [number | null, number | null] {
  if (s >= 1) return [1, 1];
  if (s <= 0) return [null, null];
  const sd = Math.sqrt(v);
  if (how === 'plain') return [Math.max(0, s - z * s * sd), Math.min(1, s + z * s * sd)];
  if (how === 'log') return [s * Math.exp(-z * sd), Math.min(1, s * Math.exp(z * sd))];
  const l = Math.log(s);
  const c = Math.log(-l);
  const h = (z * sd) / -l;
  return [Math.exp(-Math.exp(c + h)), Math.exp(-Math.exp(c - h))];
}

/** The curve through observations sorted by time. */
export function kaplanMeier(obs: readonly Obs[], z: number, how: Interval): Point[] {
  let n = 0;
  for (const o of obs) n += o.w;
  let s = 1;
  let v = 0;
  const out: Point[] = [];
  for (let i = 0; i < obs.length; ) {
    const t = obs[i].t;
    let d = 0;
    let c = 0;
    for (; i < obs.length && obs[i].t === t; i++) {
      if (obs[i].event) d += obs[i].w;
      else c += obs[i].w;
    }
    if (d) {
      s = d === n ? 0 : (s * (n - d)) / n;
      if (d < n) v += d / (n * (n - d));
    }
    const [lo, hi] = bounds(s, v, z, how);
    out.push({
      t,
      atRisk: n,
      events: d,
      censored: c,
      s,
      se: s > 0 ? s * Math.sqrt(v) : null,
      lo,
      hi,
    });
    n -= d + c;
  }
  return out;
}

/** First time a curve is at or below `q`. */
export function reaches(pts: readonly Point[], q: number, pick: (p: Point) => number | null) {
  for (const p of pts) {
    const v = pick(p);
    // A curve that has hit zero is below any level.
    if ((v ?? 0) <= q + 1e-12) return p.t;
  }
  return null;
}

/** Area under the curve from 0 to `tau`, holding the last value beyond the end, which only suits a curve at zero. */
export function area(pts: readonly Point[], tau: number) {
  let a = 0;
  let s = 1;
  let prev = 0;
  for (const p of pts) {
    if (p.t >= tau) break;
    a += s * (p.t - prev);
    prev = p.t;
    s = p.s;
  }
  return a + s * (tau - prev);
}

/** Survival and number at risk at time `t`. */
export function readAt<P extends { t: number; atRisk: number }>(pts: readonly P[], t: number) {
  let last: P | null = null;
  let atRisk = 0;
  for (const p of pts) {
    if (p.t >= t) {
      atRisk = p.atRisk;
      if (p.t === t) last = p;
      break;
    }
    last = p;
  }
  return { last, atRisk };
}

/** Mantel–Cox log-rank statistic over `k` groups, or null when it is undefined. */
export function logRank(obs: readonly Obs[], k: number): number | null {
  const n = new Array<number>(k).fill(0);
  let N = 0;
  for (const o of obs) {
    n[o.g] += o.w;
    N += o.w;
  }
  const m = k - 1;
  const diff = new Array<number>(m).fill(0);
  const V = diff.map(() => new Array<number>(m).fill(0));
  const d = new Array<number>(k);
  const gone = new Array<number>(k);
  for (let i = 0; i < obs.length; ) {
    const t = obs[i].t;
    d.fill(0);
    gone.fill(0);
    let D = 0;
    for (; i < obs.length && obs[i].t === t; i++) {
      const o = obs[i];
      gone[o.g] += o.w;
      if (o.event) {
        d[o.g] += o.w;
        D += o.w;
      }
    }
    if (D) {
      const f = N > 1 ? (D * (N - D)) / (N - 1) : 0;
      for (let a = 0; a < m; a++) {
        const pa = n[a] / N;
        diff[a] += d[a] - D * pa;
        for (let b = 0; b < m; b++) V[a][b] += f * pa * ((a === b ? 1 : 0) - n[b] / N);
      }
    }
    for (let a = 0; a < k; a++) {
      n[a] -= gone[a];
      N -= gone[a];
    }
  }
  // Solve V x = diff by Gaussian elimination with pivoting.
  const scale = Math.max(...V.map((r, i) => r[i]));
  const A = V.map((r, i) => [...r, diff[i]]);
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (!(Math.abs(A[c][c]) > scale * 1e-10)) return null;
    for (let r = 0; r < m; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let j = c; j <= m; j++) A[r][j] -= f * A[c][j];
    }
  }
  let x = 0;
  for (let i = 0; i < m; i++) x += (diff[i] * A[i][m]) / A[i][i];
  return Math.max(0, x);
}
