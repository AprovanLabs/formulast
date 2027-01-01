// Tile rows along one axis and the exact search for the best offset.
import { tolerance } from '../_shared/w3-spaces-plan';

export const MOST = 1000;

export const PATTERNS = {
  straight: 'Straight grid',
  half: 'Half offset',
  third: 'One-third offset',
  quarter: 'One-quarter offset',
} as const;
export type Pattern = keyof typeof PATTERNS;
export const CYCLE: Record<Pattern, number> = { straight: 1, half: 2, third: 3, quarter: 4 };

export interface Axis {
  /** Length to cover. */
  span: number;
  /** Tile size along this axis. */
  tile: number;
  joint: number;
  /** Differences this small are rounding. */
  tol?: number;
}

export interface Piece {
  at: number;
  len: number;
  cut: boolean;
}

export const pitch = (a: Axis) => a.tile + a.joint;
/** Pieces thinner than this are rounding, and pieces this close to whole are whole. */
export const dust = (a: Axis) => pitch(a) * 1e-7;
/** How far apart two lengths may be and still tie. */
export const slack = (a: Axis) => a.tol ?? dust(a) * 10;

/** An axis whose span moves onto an exact fit of whole or staggered tiles when nearly there. */
export function axis(span: number, tile: number, joint: number, cycle: number, unit: string): Axis {
  const tol = tolerance(unit, tile);
  const p = tile + joint;
  let [fit, off] = [span, tol];
  // Whole tiles first, with n − 1, n, or n + 1 joints, then the shifts of staggered rows.
  for (const step of cycle > 1 ? [p, p / cycle] : [p]) {
    for (const end of joint > 0 ? [joint, 0, -joint] : [0]) {
      const n = Math.round((span + end) / step);
      const v = n * step - end;
      if (v > tol && Math.abs(v - span) <= off) {
        fit = v;
        off = Math.abs(v - span);
      }
    }
    if (fit !== span || off < tol) break;
  }
  return { span: fit, tile, joint, tol };
}

export function wrap(v: number, a: Axis): number {
  const p = pitch(a);
  let r = v - Math.floor(v / p) * p;
  if (r < dust(a) || p - r < dust(a)) r = 0;
  return r;
}

interface Run {
  first: number;
  count: number;
  head: number;
  tail: number;
  headCut: boolean;
  tailCut: boolean;
}

/** The row of tiles whose edges start at `o` (in [0, pitch)) plus whole pitches. */
function run(a: Axis, o: number): Run {
  const { span, tile, joint } = a;
  const p = tile + joint;
  const e = dust(a);
  const first = o - joint > e ? o - p : o;
  const count = Math.max(1, Math.ceil((span - e - first) / p));
  const last = first + (count - 1) * p;
  const clip = (s: number) => Math.min(s + tile, span) - Math.max(s, 0);
  let head = clip(first);
  let tail = clip(last);
  const headCut = head < tile - e;
  const tailCut = tail < tile - e;
  if (!headCut) head = tile;
  if (!tailCut) tail = tile;
  return { first, count, head, tail, headCut, tailCut };
}

export function pieces(a: Axis, o: number): Piece[] {
  const r = run(a, o);
  const p = pitch(a);
  const out: Piece[] = [];
  for (let k = 0; k < r.count; k++) {
    const at = Math.max(0, r.first + k * p);
    if (k === 0) out.push({ at, len: r.head, cut: r.headCut });
    else if (k === r.count - 1) out.push({ at, len: r.tail, cut: r.tailCut });
    else out.push({ at, len: a.tile, cut: false });
  }
  return out;
}

export const rowsIn = (a: Axis, o: number) => run(a, o).count;

export interface Score {
  offset: number;
  /** Smallest piece, or the whole tile when nothing is cut. */
  least: number;
  cuts: number;
  balanced: boolean;
}

/** Phases in use: the shift of each distinct row and how many rows share it. */
export interface Phases {
  shift: number[];
  weight: number[];
}

export function phases(a: Axis, cycle: number, rows: number): Phases {
  const n = Math.min(cycle, rows);
  const shift: number[] = [];
  const weight: number[] = [];
  for (let i = 0; i < n; i++) {
    shift.push((i * pitch(a)) / cycle);
    weight.push(Math.floor((rows - 1 - i) / cycle) + 1);
  }
  return { shift, weight };
}

const near = (a: Axis, u: number, v: number) => {
  const p = pitch(a);
  const d = Math.abs(u - v) % p;
  return Math.min(d, p - d) <= slack(a);
};

export function score(a: Axis, ph: Phases, offset: number): Score {
  let least = a.tile;
  let cuts = 0;
  const starts = ph.shift.map((s) => wrap(offset + s, a));
  starts.forEach((s, i) => {
    const r = run(a, s);
    least = Math.min(least, r.head, r.tail);
    cuts += ph.weight[i] * ((r.headCut ? 1 : 0) + (r.count > 1 && r.tailCut ? 1 : 0));
  });
  const balanced = starts.every((s) =>
    starts.some((t) => near(a, t, wrap(a.span - a.tile - s, a))),
  );
  return { offset, least, cuts, balanced };
}

/** Edge pieces inside one interval as lines: length = c + k·offset. */
function lines(a: Axis, ph: Phases, mid: number): [number, number][] {
  const out: [number, number][] = [];
  const e = dust(a);
  for (const s of ph.shift) {
    const r = run(a, wrap(mid + s, a));
    const last = r.first + (r.count - 1) * pitch(a);
    if (r.first < -e && r.first + a.tile < a.span - e) out.push([r.head - mid, 1]);
    else if (r.headCut) out.push([r.head, 0]);
    if (last > e && last + a.tile > a.span + e) out.push([r.tail + mid, -1]);
  }
  return out;
}

/** Every offset worth trying: where a piece appears or vanishes, where two edge pieces are
 * equal, and where the pattern mirrors itself. */
export function candidates(a: Axis, ph: Phases): number[] {
  const p = pitch(a);
  const e = dust(a);
  const breaks: number[] = [0];
  for (const s of ph.shift)
    for (const b of [0, a.joint, a.span, a.span - a.tile]) breaks.push(wrap(b - s, a));
  const uniq = (xs: number[]) => {
    const sorted = xs.slice().sort((u, v) => u - v);
    return sorted.filter((v, i) => i === 0 || v - sorted[i - 1] > e);
  };
  const cuts = uniq(breaks);
  const all = cuts.slice();
  for (let i = 0; i < cuts.length; i++) {
    const lo = cuts[i];
    const hi = i + 1 < cuts.length ? cuts[i + 1] : p;
    const ls = lines(a, ph, (lo + hi) / 2);
    for (const [c1, k1] of ls)
      for (const [c2, k2] of ls)
        if (k1 > k2) {
          const x = (c2 - c1) / (k1 - k2);
          if (x > lo + e && x < hi - e) all.push(x);
        }
  }
  for (const s of ph.shift)
    for (const t of ph.shift) {
      const x = (a.span - a.tile - s - t) / 2;
      all.push(wrap(x, a), wrap(x + p / 2, a));
    }
  return uniq(all);
}

export type Goal = 'avoid' | 'fewest';

/** Whether `u` beats `v`. */
export function better(a: Axis, goal: Goal, least: number, u: Score, v: Score): boolean {
  const e = slack(a);
  const wider = Math.abs(u.least - v.least) > e ? u.least > v.least : null;
  const fewer = u.cuts !== v.cuts ? u.cuts < v.cuts : null;
  const even = u.balanced !== v.balanced ? u.balanced : null;
  if (goal === 'fewest') {
    const [fu, fv] = [u.least >= least - e, v.least >= least - e];
    if (fu !== fv) return fu;
    if (fu) return fewer ?? even ?? wider ?? u.offset < v.offset;
  }
  return wider ?? even ?? fewer ?? u.offset < v.offset;
}

export function best(a: Axis, ph: Phases, goal: Goal, least: number): Score {
  let top: Score | null = null;
  for (const c of candidates(a, ph)) {
    const s = score(a, ph, c);
    if (!top || better(a, goal, least, s, top)) top = s;
  }
  return top!;
}

const cutEnds = (r: Run) => (r.headCut ? 1 : 0) + (r.count > 1 && r.tailCut ? 1 : 0);

/** The pair of offsets with the fewest cut pieces on the whole surface, or null when no pair
 * keeps every piece above `share` of its side. Ties keep the answer found one axis at a time. */
export function fewestCuts(
  ax: Axis,
  ay: Axis,
  cycle: number,
  share: number,
): { ox: number; oy: number } | null {
  const fits = (a: Axis, s: Score) => s.least >= share * a.tile - slack(a);
  const py = phases(ay, 1, 1);
  const y0 = best(ay, py, 'fewest', share * ay.tile);
  if (!fits(ay, y0)) return null;
  const x0 = best(ax, phases(ax, cycle, rowsIn(ay, y0.offset)), 'fewest', share * ax.tile);

  // Per number of rows, the best offset across for each pattern of cut end rows.
  const cache = new Map<string, { x: Score; cuts: number } | null>();
  const across = (rows: number, head: boolean, tail: boolean) => {
    const key = `${rows}${head}${tail}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const ph = phases(ax, cycle, rows);
    const whole = ph.weight.slice();
    if (head) whole[0]--;
    if (tail && rows > 1) whole[(rows - 1) % cycle]--;
    let top: { x: Score; cuts: number } | null = null;
    for (const c of candidates(ax, ph)) {
      const x = score(ax, ph, c);
      if (!fits(ax, x)) continue;
      let cuts = 0;
      ph.shift.forEach((s, i) => {
        const r = run(ax, wrap(c + s, ax));
        cuts += (ph.weight[i] - whole[i]) * r.count + whole[i] * cutEnds(r);
      });
      const ranked = { ...x, cuts };
      if (!top || better(ax, 'fewest', share * ax.tile, ranked, top.x)) top = { x: ranked, cuts };
    }
    cache.set(key, top);
    return top;
  };

  let found: { ox: number; oy: number; cuts: number; y: Score } | null = null;
  if (fits(ax, x0)) {
    const tiles = lay(ax, ay, cycle, x0.offset, y0.offset);
    found = {
      ox: x0.offset,
      oy: y0.offset,
      cuts: tiles.filter((t) => t.cutX || t.cutY).length,
      y: y0,
    };
  }
  for (const c of candidates(ay, py)) {
    const y = score(ay, py, c);
    if (!fits(ay, y)) continue;
    const r = run(ay, c);
    const a = across(r.count, r.headCut, r.tailCut);
    if (!a) continue;
    const tie = found && a.cuts === found.cuts && found.oy !== y0.offset;
    if (!found || a.cuts < found.cuts || (tie && better(ay, 'fewest', 0, y, found!.y)))
      found = { ox: a.x.offset, oy: c, cuts: a.cuts, y };
  }
  return found && { ox: found.ox, oy: found.oy };
}

export interface Tile {
  x: number;
  y: number;
  w: number;
  h: number;
  cutX: boolean;
  cutY: boolean;
}

/** Every piece on the surface, row by row from the top left. */
export function lay(ax: Axis, ay: Axis, cycle: number, ox: number, oy: number): Tile[] {
  const rows = pieces(ay, oy);
  const kinds = Array.from({ length: Math.min(cycle, rows.length) }, (_, i) =>
    pieces(ax, wrap(ox + (i * pitch(ax)) / cycle, ax)),
  );
  const out: Tile[] = [];
  rows.forEach((r, j) => {
    for (const c of kinds[j % cycle])
      out.push({ x: c.at, y: r.at, w: c.len, h: r.len, cutX: c.cut, cutY: r.cut });
  });
  return out;
}

export const isSliver = (t: Tile, ax: Axis, ay: Axis, share: number) =>
  (t.cutX && t.w < share * ax.tile - slack(ax)) || (t.cutY && t.h < share * ay.tile - slack(ay));

/** An offset set by hand, moved onto a nearby offset where a piece turns whole or the layout
 * mirrors itself. */
export function settle(a: Axis, ph: Phases, v: number): number {
  const o = wrap(v, a);
  const p = pitch(a);
  let [fit, off] = [o, a.tol ?? 0];
  for (const c of candidates(a, ph)) {
    const d = Math.abs(c - o);
    const gap = Math.min(d, p - d);
    if (gap <= off) [fit, off] = [c, gap];
  }
  return fit;
}

/** Identical strips one tile yields. */
export const strips = (a: Axis, len: number) =>
  Math.max(1, Math.floor((a.tile + (a.tol ?? a.tile * 1e-7)) / len));

export const FILL = { whole: '#dfe5fb', cut: '#f6cf7a', sliver: '#e58a80' };
