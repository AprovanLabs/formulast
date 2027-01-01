import { clamp } from 'formulast';
import { betaTails, normSf } from 'formulast/lib/stats';
import { moments, order, ranks, varies } from '../_shared/w3-stats-data';

export type Method = 'pearson' | 'spearman' | 'kendall';
export interface Pair {
  r: number;
  p: number;
}

/** A column ready to pair: its values, whether each is present, and their order. */
export interface Series {
  xs: Float64Array;
  has: Uint8Array;
  count: number;
  /** Indices of present values, ascending. */
  sorted: Int32Array;
  unit: Float64Array | null;
}

/** Deviations scaled to unit length, or null when the values don't vary. */
function unit(xs: ArrayLike<number>): Float64Array | null {
  const { ss, dev } = moments(xs);
  if (!ss) return null;
  const k = 1 / Math.sqrt(ss);
  const u = new Float64Array(dev.length);
  for (let i = 0; i < dev.length; i++) u[i] = dev[i] * k;
  return u;
}

export function series(values: readonly (number | null)[], method: Method): Series {
  const n = values.length;
  const xs = new Float64Array(n);
  const has = new Uint8Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (v !== null) {
      xs[i] = v;
      has[i] = 1;
      count++;
    } else xs[i] = Infinity;
  }
  const sorted =
    method === 'pearson' ? new Int32Array(0) : Int32Array.from(order(xs).slice(0, count));
  let u: Float64Array | null = null;
  if (count === n && method !== 'kendall') u = unit(method === 'spearman' ? ranks(xs, sorted) : xs);
  return { xs, has, count, sorted, unit: u };
}

/** Correlation of two unit vectors, with the two-sided t test on n − 2 degrees of freedom. */
function pearson(a: Float64Array, b: Float64Array): Pair {
  let r = 0;
  for (let i = 0; i < a.length; i++) r += a[i] * b[i];
  return fromR(r, a.length);
}

function fromR(raw: number, n: number): Pair {
  const r = clamp(raw, -1, 1);
  const rest = (1 - r) * (1 + r);
  if (rest < 1e-15) return { r: Math.sign(r), p: 0 };
  return { r, p: betaTails((n - 2) / 2, 0.5, rest, r * r)[0] };
}

/** The shared rows of two columns, in the order of `a`. */
function shared(a: Series, b: Series): Int32Array {
  if (b.count === b.xs.length) return a.sorted;
  const out = new Int32Array(a.count);
  let k = 0;
  for (let i = 0; i < a.count; i++) if (b.has[a.sorted[i]]) out[k++] = a.sorted[i];
  return out.subarray(0, k);
}

/** Chance of at most `c` inversions in a random ordering of n items. */
function inversions(n: number, cache: Map<number, number[]>): number[] {
  const hit = cache.get(n);
  if (hit) return hit;
  const half = Math.floor((n * (n - 1)) / 4);
  let d = [1];
  for (let k = 2; k <= n; k++) {
    const len = Math.min(half + 1, (k * (k - 1)) / 2 + 1);
    const next = new Array<number>(len);
    let acc = 0;
    for (let i = 0; i < len; i++) {
      if (i < d.length) acc += d[i];
      if (i >= k) acc -= d[i - k];
      next[i] = Math.max(0, acc) / k;
    }
    d = next;
  }
  for (let i = 1; i < d.length; i++) d[i] += d[i - 1];
  cache.set(n, d);
  return d;
}

/** Sums over groups of tied values: pairs, ordered triples, and the variance term. */
function addTies(t: number[], g: number) {
  if (g < 2) return;
  t[0] += (g * (g - 1)) / 2;
  t[1] += g * (g - 1) * (g - 2);
  t[2] += g * (g - 1) * (2 * g + 5);
}

/** Kendall's τ-b in O(n log n), counting discordant pairs with a Fenwick tree. */
function kendall(a: Series, b: Series, ox: Int32Array, cache: Map<number, number[]>): Pair | null {
  const n = ox.length;
  const oy = shared(b, a);
  const rank = new Int32Array(a.xs.length);
  const tx = [0, 0, 0];
  const ty = [0, 0, 0];
  let top = 0;
  for (let i = 0; i < n; ) {
    let j = i + 1;
    while (j < n && b.xs[oy[j]] === b.xs[oy[i]]) j++;
    top++;
    for (let k = i; k < j; k++) rank[oy[k]] = top;
    addTies(ty, j - i);
    i = j;
  }
  const tot = (n * (n - 1)) / 2;
  if (top === 1) return null;
  const tree = new Int32Array(top + 1);
  let dis = 0;
  let joint = 0;
  for (let i = 0; i < n; ) {
    let j = i + 1;
    const x = a.xs[ox[i]];
    while (j < n && a.xs[ox[j]] === x) j++;
    addTies(tx, j - i);
    for (let k = i; k < j; k++) {
      let below = 0;
      for (let q = rank[ox[k]]; q > 0; q -= q & -q) below += tree[q];
      dis += i - below;
    }
    if (j - i > 1) {
      const g = new Int32Array(j - i);
      for (let k = i; k < j; k++) g[k - i] = rank[ox[k]];
      g.sort();
      let same = 1;
      for (let k = 1; k < g.length; k++) {
        if (g[k] === g[k - 1]) joint += same++;
        else same = 1;
      }
    }
    for (let k = i; k < j; k++) for (let q = rank[ox[k]]; q <= top; q += q & -q) tree[q]++;
    i = j;
  }
  if (tx[0] === tot) return null;
  const s = tot - tx[0] - ty[0] + joint - 2 * dis;
  const r = clamp(s / Math.sqrt(tot - tx[0]) / Math.sqrt(tot - ty[0]), -1, 1);
  if (!tx[0] && !ty[0] && n <= 33) {
    const c = Math.min(dis, tot - dis);
    return { r, p: Math.min(1, 2 * inversions(n, cache)[c]) };
  }
  const m = n * (n - 1);
  const v =
    (m * (2 * n + 5) - tx[2] - ty[2]) / 18 +
    (2 * tx[0] * ty[0]) / m +
    (tx[1] * ty[1]) / (9 * m * (n - 2));
  return { r, p: Math.min(1, 2 * normSf(Math.abs(s) / Math.sqrt(v))) };
}

/** Average ranks of the rows in `o`, centered on their mean, written at `at`. */
function centered(a: Series, o: Int32Array, at: Int32Array, out: Float64Array): number {
  const n = o.length;
  const mid = (n - 1) / 2;
  let ss = 0;
  for (let i = 0; i < n; ) {
    let j = i + 1;
    const x = a.xs[o[i]];
    while (j < n && a.xs[o[j]] === x) j++;
    const d = (i + j - 1) / 2 - mid;
    for (let k = i; k < j; k++) out[at[o[k]]] = d;
    ss += (j - i) * d * d;
    i = j;
  }
  return ss;
}

/** How many rows two columns share and their correlation, null when undefined. */
export function correlate(
  a: Series,
  b: Series,
  method: Method,
  cache: Map<number, number[]>,
): { n: number; pair: Pair | null } {
  if (a.unit && b.unit) return { n: a.count, pair: pearson(a.unit, b.unit) };
  if (method === 'kendall') {
    const ox = shared(a, b);
    return { n: ox.length, pair: ox.length < 3 ? null : kendall(a, b, ox, cache) };
  }
  if (method === 'spearman') {
    const oa = shared(a, b);
    const n = oa.length;
    if (n < 3) return { n, pair: null };
    const at = new Int32Array(a.xs.length);
    for (let i = 0; i < n; i++) at[oa[i]] = i;
    const u = new Float64Array(n);
    const v = new Float64Array(n);
    const su = centered(a, oa, at, u);
    const sv = centered(b, shared(b, a), at, v);
    if (!su || !sv) return { n, pair: null };
    let suv = 0;
    for (let i = 0; i < n; i++) suv += u[i] * v[i];
    return { n, pair: fromR(suv / Math.sqrt(su * sv), n) };
  }
  const len = a.xs.length;
  const u = new Float64Array(Math.min(a.count, b.count));
  const v = new Float64Array(u.length);
  let n = 0;
  let [mx, my] = [0, 0];
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < len; i++) {
    if (!a.has[i] || !b.has[i]) continue;
    const [x, y] = [a.xs[i], b.xs[i]];
    u[n] = x;
    v[n++] = y;
    mx += x;
    my += y;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (n < 3 || !varies(x0, x1) || !varies(y0, y1)) return { n, pair: null };
  mx /= n;
  my /= n;
  let [su, sv, suv] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const [dx, dy] = [u[i] - mx, v[i] - my];
    su += dx * dx;
    sv += dy * dy;
    suv += dx * dy;
  }
  return { n, pair: fromR(suv / Math.sqrt(su * sv), n) };
}

export type Adjust = 'none' | 'holm' | 'bonferroni' | 'bh';

export function adjust(ps: readonly number[], how: Adjust): number[] {
  const m = ps.length;
  if (how === 'none') return ps.slice();
  if (how === 'bonferroni') return ps.map((p) => Math.min(1, p * m));
  const order = ps.map((_, i) => i).sort((a, b) => ps[a] - ps[b]);
  const out = new Array<number>(m);
  if (how === 'holm') {
    let run = 0;
    order.forEach((i, k) => {
      run = Math.max(run, Math.min(1, ps[i] * (m - k)));
      out[i] = run;
    });
  } else {
    let run = 1;
    for (let k = m - 1; k >= 0; k--) {
      run = Math.min(run, (ps[order[k]] * m) / (k + 1));
      out[order[k]] = run;
    }
  }
  return out;
}

/**
 * An order that puts strongly related columns side by side: average-linkage clustering on
 * 1 − |r|, joining each pair of groups at their most similar ends.
 */
export function similarOrder(m: (number | null)[][]): number[] {
  const sim = (a: number, b: number) => Math.abs(m[a][b] ?? 0);
  let sets = m.map((_, i) => [i]);
  while (sets.length > 1) {
    let best = -1;
    let [bi, bj] = [0, 1];
    for (let i = 0; i < sets.length; i++)
      for (let j = i + 1; j < sets.length; j++) {
        let t = 0;
        for (const a of sets[i]) for (const b of sets[j]) t += sim(a, b);
        t /= sets[i].length * sets[j].length;
        if (t > best) [best, bi, bj] = [t, i, j];
      }
    const [a, b] = [sets[bi], sets[bj]];
    const ra = a.slice().reverse();
    const rb = b.slice().reverse();
    const options = [
      [a, b],
      [ra, b],
      [a, rb],
      [ra, rb],
    ];
    let pick = options[0];
    let most = -1;
    for (const o of options) {
      const v = sim(o[0][o[0].length - 1], o[1][0]);
      if (v > most) [most, pick] = [v, o];
    }
    const joined = [...pick[0], ...pick[1]];
    sets = sets.filter((_, i) => i !== bj);
    sets[bi] = joined;
  }
  return sets[0] ?? [];
}
