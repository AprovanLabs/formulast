import type { Found } from './solve';

/** Work allowed in the meet-in-the-middle pass, counted in partial sums. */
export const MEET_LIMIT = 90000;
const PAIRS = 600;
const RAW = 4000;
const KEEP = 60;

interface Group {
  /** Sorted keys: (sum - base) * P + member bits. */
  keys: Float64Array;
  base: number;
}
interface Half {
  idx: number[];
  val: number[];
  P: number;
  groups: Group[];
  least: number[];
  most: number[];
  count: number[];
}

function half(v: number[], idx: number[]): Half {
  const val = idx.map((i) => v[i]);
  const s = val.slice().sort((a, b) => a - b);
  const h = val.length;
  const least = [0];
  const most = [0];
  const count = [1];
  for (let r = 0; r < h; r++) {
    least.push(least[r] + s[r]);
    most.push(most[r] + s[h - 1 - r]);
    count.push(Math.round((count[r] * (h - r)) / (r + 1)));
  }
  return { idx, val, P: 2 ** h, groups: [], least, most, count };
}

const fits = (H: Half, range: number) => (range + 1) * H.P <= 2 ** 52;

/** Every subset of exactly r members, sorted by sum. */
function group(H: Half, r: number): Group {
  const old = H.groups[r];
  if (old) return old;
  const { val, P } = H;
  const h = val.length;
  const base = H.least[r];
  const keys = new Float64Array(H.count[r]);
  // Walk the smaller of the chosen and the left-out members.
  const flip = r > h - r;
  const q = flip ? h - r : r;
  const sign = flip ? -1 : 1;
  let s1 = -base;
  let m1 = 0;
  const bit = new Float64Array(h);
  const dv = new Float64Array(h);
  for (let j = 0; j < h; j++) {
    bit[j] = sign * 2 ** j;
    dv[j] = sign * val[j];
    if (flip) {
      s1 += val[j];
      m1 += 2 ** j;
    }
  }
  if (q === 0) keys[0] = s1 * P + m1;
  else {
    const at = new Int32Array(q);
    const acc = new Float64Array(q);
    const msk = new Float64Array(q);
    acc[0] = s1;
    msk[0] = m1;
    const last = q - 1;
    for (let d = 0; d < last; d++) {
      at[d] = d;
      acc[d + 1] = acc[d] + dv[d];
      msk[d + 1] = msk[d] + bit[d];
    }
    let c = 0;
    let j = last;
    for (;;) {
      const s0 = acc[last];
      const m0 = msk[last];
      for (; j < h; j++) keys[c++] = (s0 + dv[j]) * P + (m0 + bit[j]);
      let d = last - 1;
      while (d >= 0 && at[d] === h - q + d) d--;
      if (d < 0) break;
      j = at[d] + 1;
      for (; d < last; d++, j++) {
        at[d] = j;
        acc[d + 1] = acc[d] + dv[j];
        msk[d + 1] = msk[d] + bit[j];
      }
    }
    keys.sort();
  }
  H.groups[r] = { keys, base };
  return H.groups[r];
}

/** Every subset of a half, of any size. */
function everything(H: Half): Group {
  const { val, P } = H;
  let base = 0;
  for (const x of val) if (x < 0) base += x;
  const keys = new Float64Array(P);
  keys[0] = -base * P;
  let len = 1;
  for (let j = 0; j < val.length; j++) {
    const add = val[j] * P + len;
    for (let i = 0; i < len; i++) keys[len + i] = keys[i] + add;
    len *= 2;
  }
  keys.sort();
  return { keys, base };
}

function popcounts(P: number): Uint8Array {
  const bits = new Uint8Array(P);
  for (let i = 1; i < P; i++) bits[i] = bits[i >> 1] + (i & 1);
  return bits;
}

/** Sorts the subsets of a half into groups by size, keeping each group in order. */
function split(H: Half, g: Group) {
  const { keys, base } = g;
  const P = H.P;
  const h = H.val.length;
  const bits = popcounts(P);
  const fill = new Int32Array(h + 1);
  const out: Float64Array[] = [];
  const shift: number[] = [];
  for (let r = 0; r <= h; r++) {
    out.push(new Float64Array(H.count[r]));
    shift.push((H.least[r] - base) * P);
    H.groups[r] = { keys: out[r], base: H.least[r] };
  }
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const r = bits[key - Math.floor(key / P) * P];
    out[r][fill[r]++] = key - shift[r];
  }
}

function members(H: Half, key: number, out: number[]) {
  let m = key % H.P;
  for (let j = 0; m > 0; j++) {
    const b = m % 2;
    if (b) out.push(H.idx[j]);
    m = (m - b) / 2;
  }
}

/** First index whose key is at least `key`. */
function lower(keys: Float64Array, key: number): number {
  let a = 0;
  let b = keys.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (keys[m] < key) a = m + 1;
    else b = m;
  }
  return a;
}

function before(p: Found, q: Found, target: number): boolean {
  const d = Math.abs(p.total - target) - Math.abs(q.total - target);
  if (d) return d < 0;
  for (let i = 0; i < p.items.length; i++)
    if (p.items[i] !== q.items[i]) return p.items[i] < q.items[i];
  return false;
}

/** Calls `hit` for each pair of keys whose total lies in [lo, hi], until it returns true. */
function join(
  A: Half,
  ga: Group,
  B: Half,
  gb: Group,
  lo: number,
  hi: number,
  hit: (ka: number, kb: number, total: number) => boolean,
): boolean {
  const ka = ga.keys;
  const kb = gb.keys;
  const pa = A.P;
  const pb = B.P;
  const off = ga.base + gb.base;
  const top = Math.floor(kb[kb.length - 1] / pb);
  let y1 = kb.length;
  let y0 = y1;
  // Keys of A below `limit` cannot reach the window.
  let limit = (lo - off - top) * pa;
  const end = lower(ka, (hi - off + 1) * pa);
  for (let x = lower(ka, limit); x < end; x++) {
    const key = ka[x];
    if (key < limit) continue;
    const sa = Math.floor(key / pa) + off;
    const ceil = (hi - sa + 1) * pb;
    while (y1 > 0 && kb[y1 - 1] >= ceil) y1--;
    if (y1 === 0) break;
    if (y0 > y1) y0 = y1;
    const floor = (lo - sa) * pb;
    if (kb[y1 - 1] < floor) {
      limit = (lo - off - Math.floor(kb[y1 - 1] / pb)) * pa;
      continue;
    }
    while (y0 > 0 && kb[y0 - 1] >= floor) y0--;
    for (let y = y0; y < y1; y++) if (hit(key, kb[y], sa + Math.floor(kb[y] / pb))) return true;
    limit = -1;
  }
  return false;
}

/** Smallest distance from `target` of any pair, or `best` if none is closer. */
function closest(A: Half, ga: Group, B: Half, gb: Group, target: number, best: number): number {
  const ka = ga.keys;
  const kb = gb.keys;
  const pa = A.P;
  const pb = B.P;
  const off = ga.base + gb.base - target;
  const nb = kb.length;
  let y = nb - 1;
  let sb = Math.floor(kb[y] / pb);
  for (let x = 0; x < ka.length; x++) {
    const sa = Math.floor(ka[x] / pa) + off;
    while (y > 0 && sa + sb > 0) sb = Math.floor(kb[--y] / pb);
    const d = Math.abs(sa + sb);
    if (d < best) best = d;
    if (y + 1 < nb) {
      const e = Math.abs(sa + Math.floor(kb[y + 1] / pb));
      if (e < best) best = e;
    }
    if (best === 0 || (y === 0 && sa + sb > best)) break;
  }
  return best;
}

export interface Met {
  found: Found[];
  cleared: number;
  stopped: 'done' | 'enough' | 'limit';
  optimal: boolean;
  steps: number;
  /** Stopped because too many combinations fit. */
  cut?: boolean;
}

function keep(level: Found[], s: Found, room: number, target: number) {
  let at = level.length;
  while (at > 0 && before(s, level[at - 1], target)) at--;
  if (at < room) {
    level.splice(at, 0, s);
    if (level.length > room) level.pop();
  }
}

/**
 * Meet in the middle: splits the items in two, lists the sums each half can make,
 * and joins the lists, smallest combinations first, starting at size `from`.
 */
export function meet(
  v: number[],
  idx: number[],
  target: number,
  tol: number,
  want: number,
  from: number,
  budget: number,
): Met {
  const hs = halves(v, idx);
  const all = hs[0].P + hs[1].P;
  if (all > budget) return pass(hs, idx.length, target, tol, want, from, budget, false, false);
  // A short pass by size settles easy cases before every subset is listed.
  const quick = pass(hs, idx.length, target, tol, want, from, all / 4, false, false);
  if (quick.stopped !== 'limit' || quick.cut) return quick;
  let span = 1;
  for (const i of idx) span += Math.abs(v[i]);
  // Rough number of fits. When it is huge, listing them all would overflow.
  const guess = (hs[0].P * hs[1].P * (2 * tol + 1)) / span;
  const rest = pass(
    hs,
    idx.length,
    target,
    tol,
    want - quick.found.length,
    quick.cleared + 1,
    budget - quick.steps,
    false,
    guess < 50 * RAW,
  );
  return {
    found: quick.found.concat(rest.found),
    cleared: rest.cleared,
    stopped: rest.stopped,
    optimal: quick.optimal || rest.optimal,
    steps: quick.steps + rest.steps,
  };
}

function halves(v: number[], idx: number[]): [Half, Half] {
  // Interleave by rank so both halves look alike.
  const order = idx.slice().sort((a, b) => v[a] - v[b] || a - b);
  const ia: number[] = [];
  const ib: number[] = [];
  order.forEach((i, j) => {
    ((j & 3) === 0 || (j & 3) === 3 ? ia : ib).push(i);
  });
  ia.sort((a, b) => a - b);
  ib.sort((a, b) => a - b);
  return [half(v, ia), half(v, ib)];
}

function pass(
  [A, B]: [Half, Half],
  n: number,
  target: number,
  tol: number,
  want: number,
  from: number,
  budget: number,
  firstOnly = false,
  whole = true,
): Met {
  const ia = A.idx;
  const ib = B.idx;
  const lo = target - tol;
  const hi = target + tol;
  const found: Found[] = [];
  let cleared = from - 1;
  let steps = 0;
  let left = budget;
  let pairs = PAIRS;
  let optimal = false;
  const make = (ka: number, kb: number, total: number): Found => {
    const items: number[] = [];
    members(A, ka, items);
    members(B, kb, items);
    items.sort((p, q) => p - q);
    return { items, total };
  };

  // When both halves fit whole, one join finds every combination at once.
  const range = (H: Half) => H.val.reduce((t, x) => t + Math.abs(x), 0);
  if (whole && fits(A, range(A)) && fits(B, range(B))) {
    const ga = everything(A);
    const gb = everything(B);
    steps += A.P + B.P;
    const ba = popcounts(A.P);
    const bb = popcounts(B.P);
    // Per size: closest distance, number of fits, and the raw fits kept.
    const near = new Float64Array(n + 1).fill(Infinity);
    const count = new Int32Array(n + 1);
    const kept: number[][] = [];
    for (let k = 0; k <= n; k++) kept.push([]);
    let seen = 0;
    const any: Found[] = [];
    const over = join(A, ga, B, gb, lo, hi, (ka, kb, total) => {
      if (++seen > RAW) return true;
      const k = ba[ka - Math.floor(ka / A.P) * A.P] + bb[kb - Math.floor(kb / B.P) * B.P];
      if (k < from) return false;
      if (firstOnly) {
        any.push(make(ka, kb, total));
        return true;
      }
      const d = Math.abs(total - target);
      const list = kept[k];
      count[k]++;
      if (d < near[k]) {
        near[k] = d;
        if (list.length >= 3 * KEEP) list.length = 0;
      } else if (list.length >= 3 * KEEP) return false;
      list.push(ka, kb, total);
      return false;
    });
    if (any.length) return { found: any, cleared, stopped: 'enough', optimal, steps };
    if (!over) {
      for (let k = from; k <= n; k++) {
        const room = want - found.length;
        if (count[k]) {
          const list = kept[k];
          const level: Found[] = [];
          for (let h = 0; h < list.length; h += 3)
            keep(level, make(list[h], list[h + 1], list[h + 2]), room, target);
          optimal = true;
          for (const f of level) found.push(f);
          if (found.length >= want) return { found, cleared, stopped: 'enough', optimal, steps };
          if (level.length < count[k])
            return { found, cleared, stopped: 'limit', optimal, steps, cut: true };
        }
        cleared = k;
      }
      return { found, cleared: n, stopped: 'done', optimal, steps };
    }
    // Too many fits to list: reuse the same sums one size at a time.
    split(A, ga);
    split(B, gb);
    left = Math.min(left, budget / 3);
  }

  for (let k = from; k <= n; k++) {
    const splits: number[] = [];
    let cost = 0;
    for (let i = Math.max(0, k - ib.length); i <= Math.min(k, ia.length); i++) {
      const j = k - i;
      if (A.least[i] + B.least[j] > hi || A.most[i] + B.most[j] < lo) continue;
      if (!fits(A, A.most[i] - A.least[i]) || !fits(B, B.most[j] - B.least[j])) {
        cost = Infinity;
        break;
      }
      if (!A.groups[i]) cost += A.count[i];
      if (!B.groups[j]) cost += B.count[j];
      cost += (A.count[i] + B.count[j]) * (tol > 0 ? 1.5 : 0.5);
      splits.push(i);
    }
    if (cost > left) return { found, cleared, stopped: 'limit', optimal, steps };
    left -= cost;
    steps += Math.ceil(cost);

    const room = want - found.length;
    const level: Found[] = [];
    let near = 0;
    if (tol > 0) {
      near = Infinity;
      for (const i of splits) {
        near = closest(A, group(A, i), B, group(B, k - i), target, near);
        if (near === 0 || (firstOnly && near <= tol)) break;
      }
      if (near > tol) {
        cleared = k;
        continue;
      }
    }
    const gather = (w: number, skip: number) => {
      for (const i of splits) {
        const stop = join(
          A,
          group(A, i),
          B,
          group(B, k - i),
          target - w,
          target + w,
          (ka, kb, t) => {
            if (--pairs < 0) return true;
            const d = Math.abs(t - target);
            if (d <= skip) return false;
            if (level.length === room && d > Math.abs(level[room - 1].total - target)) return false;
            keep(level, make(ka, kb, t), room, target);
            return firstOnly;
          },
        );
        if (stop) return true;
      }
      return false;
    };
    let cut = gather(near, -1);
    if (!cut && level.length < room && near < tol) cut = gather(tol, near);

    // At least one pair at the closest distance of this size was kept.
    if (level.length) optimal = true;
    for (const s of level) found.push(s);
    if (found.length >= want) return { found, cleared, stopped: 'enough', optimal, steps };
    if (cut) return { found, cleared, stopped: 'limit', optimal, steps, cut };
    cleared = k;
  }
  return { found, cleared: n, stopped: 'done', optimal, steps };
}

/**
 * Looks for any combination by searching a part of the items completely.
 * Used when the full search ran out of room.
 */
export function sample(
  v: number[],
  target: number,
  tol: number,
  from: number,
  budget: number,
): { found: Found[]; steps: number } {
  const n = v.length;
  let size = 2;
  while (size < n && size < 28 && 4 * 2 ** (size / 2) <= budget) size += 2;
  let steps = 0;
  if (size >= n || size < from) return { found: [], steps };
  const order = v.map((_, i) => i).sort((a, b) => v[a] - v[b] || a - b);
  const pick = (shift: number) =>
    Array.from({ length: size }, (_, i) => order[Math.floor(((i + shift) * n) / size)]);
  for (const t of [pick(0), pick(0.5)]) {
    const m = pass(halves(v, t), t.length, target, tol, 1, from, budget, true, true);
    steps += m.steps;
    if (m.found.length) return { found: m.found, steps };
  }
  return { found: [], steps };
}

/** Whether the amounts are small enough to pack into sorted keys. */
export function packable(v: number[]): boolean {
  let span = 1;
  for (const x of v) span += Math.abs(x);
  return span * 2 ** Math.min(15, Math.ceil(v.length / 2)) <= 2 ** 52;
}
