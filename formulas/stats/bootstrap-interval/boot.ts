import { seeded } from 'formulast';
import { normCdf, normInv } from 'formulast/lib/stats';

export type Stat =
  'mean' | 'median' | 'trimmed' | 'stdev' | 'percentile' | 'iqr' | 'cv' | 'geometric';

export interface Spec {
  stat: Stat;
  /** Quantile in [0, 1] for `percentile`, or the share cut from each end for `trimmed`. */
  p: number;
}

/** The quantiles an order statistic reads, or null for statistics that use every value. */
export function levels({ stat, p }: Spec): number[] | null {
  if (stat === 'median') return [0.5];
  if (stat === 'percentile') return [p];
  if (stat === 'iqr') return [0.25, 0.75];
  return null;
}

const combine = (q: number[]) => (q.length === 2 ? q[1] - q[0] : q[0]);

/** The statistic of an ascending sample. Quantiles interpolate linearly. */
export function statistic(s: ArrayLike<number>, spec: Spec): number {
  const n = s.length;
  const lv = levels(spec);
  if (lv)
    return combine(
      lv.map((p) => {
        const at = (n - 1) * p;
        const i = Math.floor(at);
        return i + 1 < n ? s[i] + (s[i + 1] - s[i]) * (at - i) : s[i];
      }),
    );
  if (spec.stat === 'trimmed') {
    const cut = Math.floor(spec.p * n + 1e-9);
    let t = 0;
    for (let i = cut; i < n - cut; i++) t += s[i];
    return t / (n - 2 * cut);
  }
  if (spec.stat === 'geometric') {
    let t = 0;
    for (let i = 0; i < n; i++) t += Math.log(s[i]);
    return Math.exp(t / n);
  }
  let t = 0;
  for (let i = 0; i < n; i++) t += s[i];
  const m = t / n;
  if (spec.stat === 'mean') return m;
  let v = 0;
  for (let i = 0; i < n; i++) v += (s[i] - m) * (s[i] - m);
  const sd = Math.sqrt(v / (n - 1));
  return spec.stat === 'cv' ? sd / m : sd;
}

export const sorted = (xs: ArrayLike<number>) => Float64Array.from(xs).sort();

/** Leave-one-out values of the statistic. */
export function jackknife(s: Float64Array, spec: Spec): number[] {
  const n = s.length;
  const out: number[] = [];
  const lv = levels(spec);
  if (lv) {
    // Reading around the dropped value avoids copying the sample.
    for (let d = 0; d < n; d++) {
      const get = (i: number) => s[i < d ? i : i + 1];
      out.push(
        combine(
          lv.map((p) => {
            const at = (n - 2) * p;
            const i = Math.floor(at);
            return i + 1 < n - 1 ? get(i) + (get(i + 1) - get(i)) * (at - i) : get(i);
          }),
        ),
      );
    }
    return out;
  }
  // The statistic of the sample without position d, summed afresh.
  const exact = (d: number) => {
    const rest = new Float64Array(n - 1);
    rest.set(s.subarray(0, d));
    rest.set(s.subarray(d + 1), d);
    return statistic(rest, spec);
  };
  if (spec.stat === 'trimmed') {
    const cut = Math.floor(spec.p * (n - 1) + 1e-9);
    const hi = n - 1 - cut;
    // Only positions cut..hi can survive trimming.
    const mid = s[(cut + hi) >> 1];
    const pre = new Float64Array(n + 1);
    for (let i = cut; i <= hi; i++) pre[i + 1] = pre[i] + (s[i] - mid);
    for (let d = 0; d < n; d++) {
      // Sum of positions cut..hi-1 of the sample without d.
      const a = cut < d ? cut : cut + 1;
      const b = hi <= d ? hi : hi + 1;
      if (s[a] === s[b - 1]) {
        out.push(s[a]);
        continue;
      }
      const t = pre[b] - pre[a] - (d >= a && d < b ? s[d] - mid : 0);
      out.push(mid + t / (hi - cut));
    }
    return out;
  }
  const geo = spec.stat === 'geometric';
  const spread = spec.stat === 'stdev' || spec.stat === 'cv';
  const v = geo ? s.map(Math.log) : s;
  let t = 0;
  for (let i = 0; i < n; i++) t += v[i];
  const m = t / n;
  let ss = 0;
  for (let i = 0; i < n; i++) ss += (v[i] - m) * (v[i] - m);
  for (let d = 0; d < n; d++) {
    const lo = d === 0 ? s[1] : s[0];
    const hi = d === n - 1 ? s[n - 2] : s[n - 1];
    if (lo === hi) {
      out.push(spec.stat === 'stdev' ? 0 : spec.stat === 'cv' ? (lo > 0 ? 0 : Number.NaN) : lo);
      continue;
    }
    const mj = (t - v[d]) / (n - 1);
    const rest = ss - ((v[d] - m) * (v[d] - m) * n) / (n - 1);
    // Subtracting a dominant extreme leaves mostly rounding error.
    if (
      (d === 0 || d === n - 1) &&
      (Math.abs(mj) < 1e-4 * Math.abs(v[d]) || (spread && rest < 1e-6 * ss))
    )
      out.push(exact(d));
    else if (geo) out.push(Math.exp(mj));
    else if (!spread) out.push(mj);
    else {
      const sd = Math.sqrt(Math.max(0, rest) / (n - 2));
      out.push(spec.stat === 'cv' ? sd / mj : sd);
    }
  }
  return out;
}

export class Rng {
  next: () => number;
  spare = Number.NaN;
  constructor(seed: number) {
    this.next = seeded(seed);
  }
  normal() {
    if (!Number.isNaN(this.spare)) {
      const v = this.spare;
      this.spare = Number.NaN;
      return v;
    }
    const r = Math.sqrt(-2 * Math.log(1 - this.next()));
    const a = 2 * Math.PI * this.next();
    this.spare = r * Math.sin(a);
    return r * Math.cos(a);
  }
  /** Gamma variate with whole-number shape ≥ 1 (Marsaglia and Tsang). */
  gamma(k: number): number {
    if (k === 1) return -Math.log(1 - this.next());
    const d = k - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    for (let i = 0; i < 100; i++) {
      const z = this.normal();
      let v = 1 + c * z;
      if (v <= 0) continue;
      v = v * v * v;
      const u = this.next();
      if (u < 1 - 0.0331 * z * z * z * z || Math.log(u) < 0.5 * z * z + d * (1 - v + Math.log(v)))
        return d * v;
    }
    return k;
  }
  beta(a: number, b: number) {
    if (a === 1) return 1 - (1 - this.next()) ** (1 / b);
    if (b === 1) return this.next() ** (1 / a);
    const x = this.gamma(a);
    return x / (x + this.gamma(b));
  }
}

/** Samples at least this large draw order statistics directly. */
export const DIRECT_FROM = 40;

export const isDirect = (n: number, spec: Spec) => n >= DIRECT_FROM && levels(spec) !== null;

/** Rough cost of one resample, in draws. */
export const costOf = (n: number, spec: Spec) =>
  isDirect(n, spec)
    ? 14 * levels(spec)!.length
    : spec.stat === 'trimmed'
      ? 2.2 * n
      : levels(spec)
        ? 1.6 * n
        : n;

/**
 * Returns a function that draws one bootstrap resample of `s` and gives its statistic.
 *
 * For quantiles of larger samples the resample is never built. The k-th smallest of n
 * uniform draws is Beta(k, n − k + 1), and later ones follow conditionally, so mapping
 * those draws onto the sorted sample has exactly the distribution of full resampling.
 */
export function resampler(s: Float64Array, spec: Spec, rng: Rng): () => number {
  const n = s.length;
  const next = rng.next;
  const lv = levels(spec);

  if (lv && isDirect(n, spec)) {
    const pos = lv.map((p) => {
      const at = (n - 1) * p;
      const i = Math.floor(at);
      return { i, w: at - i };
    });
    const need: number[] = [];
    for (const { i, w } of pos)
      for (const k of w > 0 ? [i, i + 1] : [i]) if (!need.includes(k)) need.push(k);
    const got = new Float64Array(need.length);
    const slot = pos.map(({ i }) => need.indexOf(i));
    return () => {
      let u = 0;
      let prev = -1;
      for (let j = 0; j < need.length; j++) {
        const k = need[j];
        u += (1 - u) * rng.beta(k - prev, n - k);
        prev = k;
        got[j] = s[Math.min(n - 1, Math.floor(u * n))];
      }
      const a = got[slot[0]] + (pos[0].w > 0 ? (got[slot[0] + 1] - got[slot[0]]) * pos[0].w : 0);
      if (pos.length === 1) return a;
      const b = got[slot[1]] + (pos[1].w > 0 ? (got[slot[1] + 1] - got[slot[1]]) * pos[1].w : 0);
      return b - a;
    };
  }

  if (s[0] === s[n - 1]) {
    const v = statistic(s, spec);
    return () => v;
  }

  if (spec.stat === 'trimmed') {
    const cut = Math.floor(spec.p * n + 1e-9);
    const cnt = new Int32Array(n);
    const mid = s[n >> 1];
    const c = s.map((v) => v - mid);
    // Extreme values stay out of the running total, so trimming them costs no precision.
    const reach = 1e3 * Math.max(Math.abs(c[cut]), Math.abs(c[n - 1 - cut]));
    let lo = 0;
    while (Math.abs(c[lo]) > reach) lo++;
    let hi = n - 1;
    while (Math.abs(c[hi]) > reach) hi--;
    const core = c.map((v, i) => (i < lo || i > hi ? 0 : v));
    return () => {
      cnt.fill(0);
      let t = 0;
      for (let i = 0; i < n; i++) {
        const j = (next() * n) | 0;
        cnt[j]++;
        t += core[j];
      }
      // Remove the trimmed tails from the total.
      let left = cut;
      let first = 0;
      let skipL = 0;
      for (;;) {
        const k = Math.min(cnt[first], left);
        t -= k * core[first];
        left -= k;
        if (k < cnt[first]) {
          skipL = k;
          break;
        }
        first++;
      }
      left = cut;
      let last = n - 1;
      let skipR = 0;
      for (;;) {
        const k = Math.min(cnt[last], left);
        t -= k * core[last];
        left -= k;
        if (k < cnt[last]) {
          skipR = k;
          break;
        }
        last--;
      }
      if (first === last) return s[first];
      for (let i = first; i < lo && i <= last; i++)
        t += (cnt[i] - (i === first ? skipL : 0) - (i === last ? skipR : 0)) * c[i];
      for (let i = last; i > hi && i >= first; i--)
        t += (cnt[i] - (i === first ? skipL : 0) - (i === last ? skipR : 0)) * c[i];
      return mid + t / (n - 2 * cut);
    };
  }

  if (lv) {
    const cnt = new Int32Array(n);
    const pos = lv.map((p) => (n - 1) * p);
    return () => {
      cnt.fill(0);
      for (let i = 0; i < n; i++) cnt[(next() * n) | 0]++;
      let i = 0;
      let seen = cnt[0];
      let res = 0;
      for (let j = 0; j < pos.length; j++) {
        const at = pos[j];
        const k = Math.floor(at);
        while (seen <= k) seen += cnt[++i];
        let v = s[i];
        if (at > k) {
          while (seen <= k + 1) seen += cnt[++i];
          v += (s[i] - v) * (at - k);
        }
        res = j ? v - res : v;
      }
      return res;
    };
  }

  const geo = spec.stat === 'geometric';
  if (geo || spec.stat === 'mean') {
    const v = geo ? s.map(Math.log) : s;
    return () => {
      let t = 0;
      for (let i = 0; i < n; i++) t += v[(next() * n) | 0];
      return geo ? Math.exp(t / n) : t / n;
    };
  }
  const cv = spec.stat === 'cv';
  const drawn = new Float64Array(n);
  return () => {
    // Shifting by one drawn value keeps the one-pass variance accurate and makes a
    // resample of equal values exactly constant.
    const base = s[(next() * n) | 0];
    drawn[0] = 0;
    let t = 0;
    let q = 0;
    for (let i = 1; i < n; i++) {
      const v = s[(next() * n) | 0] - base;
      drawn[i] = v;
      t += v;
      q += v * v;
    }
    let ss = q - (t * t) / n;
    if (ss < 1e-6 * q) {
      // The first draw was an outlier.
      const m = t / n;
      ss = 0;
      for (let i = 0; i < n; i++) ss += (drawn[i] - m) * (drawn[i] - m);
    }
    const sd = Math.sqrt(ss / (n - 1));
    if (!cv) return sd;
    const mean = base + t / n;
    return mean > 0 ? sd / mean : Number.NaN;
  };
}

export function quantileOf(s: ArrayLike<number>, p: number) {
  const at = (s.length - 1) * p;
  const i = Math.floor(at);
  return i + 1 < s.length ? s[i] + (s[i + 1] - s[i]) * (at - i) : s[i];
}

/** BCa acceleration from the jackknife values of each sample (Efron and Tibshirani, eq. 15.36). */
export function acceleration(jacks: number[][]): number {
  let num = 0;
  let den = 0;
  for (const j of jacks) {
    const n = j.length;
    const m = j.reduce((a, b) => a + b, 0) / n;
    let s2 = 0;
    let s3 = 0;
    for (const v of j) {
      const u = (n - 1) * (m - v);
      s2 += u * u;
      s3 += u * u * u;
    }
    num += s3 / n ** 3;
    den += s2 / n ** 2;
  }
  return den > 0 ? num / 6 / den ** 1.5 : Number.NaN;
}

/** Adjusted tail probabilities for BCa, or null when they are undefined. */
export function bca(dist: ArrayLike<number>, theta: number, acc: number, alpha: number) {
  // Treat rounding dust as a tie.
  const eps = 1e-12 * Math.max(Math.abs(theta), Math.abs(dist[dist.length - 1] - dist[0]));
  let below = 0;
  for (let i = 0; i < dist.length; i++) {
    const d = dist[i] - theta;
    if (d < -eps) below += 2;
    else if (d <= eps) below += 1;
  }
  const share = below / (2 * dist.length);
  if (!(share > 0 && share < 1) || !Number.isFinite(acc)) return null;
  const z0 = normInv(share);
  const za = normInv(alpha);
  const adj = (z: number) => {
    const w = z0 + z;
    const den = 1 - acc * w;
    return den > 0 ? normCdf(z0 + w / den) : Number.NaN;
  };
  const lo = adj(za);
  const hi = adj(-za);
  return lo < hi ? { lo, hi, z0 } : null;
}
