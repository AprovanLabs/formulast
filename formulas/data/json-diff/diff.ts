import { type Json, type JsonObject, refuse } from 'formulast';
import { canon, child, Dict, depthOf, equal, has, isObj } from '../_shared/w1-json-core';

export type Change = {
  kind: 'added' | 'removed' | 'changed' | 'moved';
  from: string | null;
  to: string | null;
  before?: Json;
  after?: Json;
};
export type Op = { op: string; path: string; from?: string; value?: Json };

const MAX_OPS = 1000;
const MAX_CHARS = 40000;
const MAX_CELLS = 40000;

/** Pairs [i, j] of a longest common subsequence of a[a0..a1) and b[b0..b1). */
function lcs(a: string[], b: string[], a0: number, a1: number, b0: number, b1: number) {
  const n = a1 - a0;
  const m = b1 - b0;
  const w = m + 1;
  const t = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) {
      const k = i * w + j;
      t[k] = a[a0 + i] === b[b0 + j] ? t[k + w + 1] + 1 : Math.max(t[k + w], t[k + 1]);
    }
  const out: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[a0 + i] === b[b0 + j]) out.push([a0 + i++, b0 + j++]);
    else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++;
    else j++;
  }
  return out;
}

/** The positions in `xs` that belong to one longest increasing subsequence. */
function increasing(xs: number[]): boolean[] {
  const tails: number[] = [];
  const prev: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[tails[mid]] < xs[i]) lo = mid + 1;
      else hi = mid;
    }
    prev.push(lo ? tails[lo - 1] : -1);
    tails[lo] = i;
  }
  const keep = xs.map(() => false);
  for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = prev[i]) keep[i] = true;
  return keep;
}

function keysOf(xs: Json[], key: string): string[] | null {
  const out: string[] = [];
  const seen = new Dict<true>();
  for (const x of xs) {
    if (!isObj(x) || !has(x, key)) return null;
    const v = x[key];
    if (typeof v !== 'string' && typeof v !== 'number') return null;
    const k = JSON.stringify(v);
    if (seen.has(k)) return null;
    seen.set(k, true);
    out.push(k);
  }
  return out;
}

export function diff(a: Json, b: Json, mode: 'index' | 'align' | 'key', key: string) {
  const changes: Change[] = [];
  const ops: Op[] = [];
  let chars = 0;
  let cells = MAX_CELLS;
  let shifts = 4000;
  let quiet = 0;
  let unaligned = 0;
  let unkeyed = 0;

  const emit = (o: Op, size = 0) => {
    if (quiet) return;
    if (o.value !== undefined && depthOf(o.value) > 14)
      refuse('A changed value nests deeper than 14 levels, too deep to carry inside a patch.');
    chars += o.path.length + (o.from?.length ?? 0) + 40 + size;
    if (ops.length >= MAX_OPS || chars > MAX_CHARS)
      refuse(
        `These documents differ too much: the patch would pass ${MAX_OPS} operations or ${MAX_CHARS} characters. Compare smaller parts.`,
      );
    ops.push(o);
  };
  const size = (v: Json) =>
    typeof v === 'object' && v !== null
      ? JSON.stringify(v).length
      : typeof v === 'string'
        ? JSON.stringify(v).length
        : 8;
  const add = (path: string, v: Json, to = path) => {
    changes.push({ kind: 'added', from: null, to, after: v });
    emit({ op: 'add', path, value: v }, size(v));
  };
  const remove = (path: string, v: Json, from = path) => {
    changes.push({ kind: 'removed', from, to: null, before: v });
    emit({ op: 'remove', path });
  };

  // `at` is where the value sits while the patch runs; `pa` and `pb` locate it in each document.
  const walk = (x: Json, y: Json, at: string, pa: string, pb: string) => {
    if (x === y) return;
    if (Array.isArray(x) && Array.isArray(y)) return arrays(x, y, at, pa, pb);
    if (isObj(x) && isObj(y)) {
      for (const k of Object.keys(x)) {
        if (has(y, k)) walk(x[k], y[k], child(at, k), child(pa, k), child(pb, k));
        else remove(child(at, k), x[k], child(pa, k));
      }
      for (const k of Object.keys(y)) if (!has(x, k)) add(child(at, k), y[k], child(pb, k));
      return;
    }
    changes.push({ kind: 'changed', from: pa, to: pb, before: x, after: y });
    emit({ op: 'replace', path: at, value: y }, size(y));
  };

  const byIndex = (x: Json[], y: Json[], at: string, pa: string, pb: string) => {
    const n = Math.min(x.length, y.length);
    for (let i = 0; i < n; i++) walk(x[i], y[i], child(at, i), child(pa, i), child(pb, i));
    for (let i = n; i < y.length; i++) add(child(at, i), y[i], child(pb, i));
    // Removals run from the end so earlier indexes stay put; the table lists them in order.
    const start = changes.length;
    for (let i = x.length - 1; i >= n; i--) remove(child(at, i), x[i], child(pa, i));
    const tail = changes.splice(start).reverse();
    for (const c of tail) changes.push(c);
  };

  const aligned = (x: Json[], y: Json[], at: string, pa: string, pb: string) => {
    let lo = 0;
    while (lo < x.length && lo < y.length && equal(x[lo], y[lo])) lo++;
    let hx = x.length;
    let hy = y.length;
    while (hx > lo && hy > lo && equal(x[hx - 1], y[hy - 1])) {
      hx--;
      hy--;
    }
    let pairs: [number, number][] = [];
    const cost = (hx - lo) * (hy - lo);
    if (cost > 0) {
      if (cost > cells) {
        unaligned++;
        return byIndex(x, y, at, pa, pb);
      }
      cells -= cost;
      const cx = x.map((v, i) => (i >= lo && i < hx ? canon(v) : ''));
      const cy = y.map((v, i) => (i >= lo && i < hy ? canon(v) : ''));
      pairs = lcs(cx, cy, lo, hx, lo, hy);
    }
    pairs.push([hx, hy]);
    let i = lo;
    let j = lo;
    for (const [ei, ej] of pairs) {
      while (i < ei && j < ej) {
        walk(x[i], y[j], child(at, j), child(pa, i), child(pb, j));
        i++;
        j++;
      }
      for (; i < ei; i++) remove(child(at, j), x[i], child(pa, i));
      for (; j < ej; j++) add(child(at, j), y[j], child(pb, j));
      i = ei + 1;
      j = ej + 1;
    }
  };

  const keyed = (
    x: Json[],
    y: Json[],
    kx: string[],
    ky: string[],
    at: string,
    pa: string,
    pb: string,
  ) => {
    const want = new Dict<true>();
    for (const k of ky) want.set(k, true);
    const orig = new Dict<number>();
    for (let i = 0; i < kx.length; i++) orig.set(kx[i], i);
    const kept = ky.filter((k) => orig.has(k));
    const stay = increasing(kept.map((k) => orig.get(k)!));
    const moved = new Dict<true>();
    kept.forEach((k, i) => {
      if (!stay[i]) moved.set(k, true);
    });
    for (let i = 0; i < x.length; i++)
      if (!want.has(kx[i]))
        changes.push({ kind: 'removed', from: child(pa, i), to: null, before: x[i] });

    // Try to express reordering with move operations while that stays cheap.
    let plan: (Op | null)[] | null = null;
    if (moved.size && moved.size <= 20 && y.length <= 400 && shifts >= y.length) {
      shifts -= y.length;
      const cur = kx.filter((k) => want.has(k));
      plan = [];
      let moves = 0;
      for (let j = 0; j < y.length && plan; j++) {
        const k = ky[j];
        if (!orig.has(k)) {
          cur.splice(j, 0, k);
          plan.push(null);
        } else if (cur[j] !== k) {
          if (++moves > moved.size) plan = null;
          else {
            const p = cur.indexOf(k, j);
            plan.push({ op: 'move', from: child(at, p), path: child(at, j) });
            cur.splice(p, 1);
            cur.splice(j, 0, k);
          }
        } else plan.push(null);
      }
    }
    for (let i = x.length - 1; i >= 0; i--)
      if (!want.has(kx[i]) || (!plan && moved.has(kx[i])))
        emit({ op: 'remove', path: child(at, i) });

    for (let j = 0; j < y.length; j++) {
      const k = ky[j];
      const i = orig.get(k);
      const here = child(at, j);
      if (i === undefined) {
        add(here, y[j], child(pb, j));
        continue;
      }
      const isMoved = moved.has(k);
      if (isMoved)
        changes.push({
          kind: 'moved',
          from: child(pa, i),
          to: child(pb, j),
          before: x[i],
          after: y[j],
        });
      if (!plan && isMoved) {
        // The item goes back in its final form; only the table needs its inner changes.
        emit({ op: 'add', path: here, value: y[j] }, size(y[j]));
        quiet++;
        walk(x[i], y[j], here, child(pa, i), child(pb, j));
        quiet--;
        continue;
      }
      const m = plan?.[j];
      if (m) emit(m);
      walk(x[i], y[j], here, child(pa, i), child(pb, j));
    }
  };

  const arrays = (x: Json[], y: Json[], at: string, pa: string, pb: string) => {
    if (mode === 'index') return byIndex(x, y, at, pa, pb);
    if (equal(x, y)) return;
    if (mode === 'key') {
      const kx = keysOf(x, key);
      const ky = kx && keysOf(y, key);
      if (kx && ky) return keyed(x, y, kx, ky, at, pa, pb);
      if (x.some(isObj) || y.some(isObj)) unkeyed++;
    }
    aligned(x, y, at, pa, pb);
  };

  walk(a, b, '', '', '');
  return { changes, ops: ops as unknown as JsonObject[], unaligned, unkeyed };
}

/** Applies add, remove, replace, and move operations to a copy. Used by the round-trip check. */
export function apply(doc: Json, ops: JsonObject[]): Json {
  let root: Json = JSON.parse(JSON.stringify(doc));
  const split = (p: string) =>
    p
      .slice(1)
      .split('/')
      .map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'));
  const parent = (ts: string[]): any => {
    let v: any = root;
    for (let i = 0; i < ts.length - 1; i++) v = v[ts[i]];
    return v;
  };
  const take = (p: string): Json => {
    const ts = split(p);
    const o = parent(ts);
    const k = ts[ts.length - 1];
    if (Array.isArray(o)) return o.splice(Number(k), 1)[0];
    const v = o[k];
    delete o[k];
    return v;
  };
  const put = (p: string, v: Json) => {
    if (p === '') {
      root = v;
      return;
    }
    const ts = split(p);
    const o = parent(ts);
    const k = ts[ts.length - 1];
    if (Array.isArray(o)) o.splice(Number(k), 0, v);
    else o[k] = v;
  };
  for (const o of ops as unknown as Op[]) {
    if (o.op === 'remove') take(o.path);
    else if (o.op === 'move') put(o.path, take(o.from!));
    else {
      if (o.op === 'replace' && o.path !== '') take(o.path);
      put(o.path, JSON.parse(JSON.stringify(o.value)));
    }
  }
  return root;
}
