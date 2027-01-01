// Geometry and checks for furniture in a rectangular room. y grows downward.
import { overlap, type Rect, unionArea } from 'formulast/lib/layout';
import { flat, moved, num, SIDES, type Side, snappers, tolerance } from '../_shared/w3-spaces-plan';

export const MOST = 20;
export const MOST_DOORS = 8;

export const FACING = {
  bottom: 'Bottom',
  top: 'Top',
  left: 'Left',
  right: 'Right',
  all: 'All sides',
  across: 'Left + right',
  along: 'Top + bottom',
  notTop: 'All but top',
  notBottom: 'All but bottom',
  notLeft: 'All but left',
  notRight: 'All but right',
  bedTop: 'Bed, head at top',
  bedRight: 'Bed, head at right',
  bedBottom: 'Bed, head at bottom',
  bedLeft: 'Bed, head at left',
} as const;
export type Facing = keyof typeof FACING;
export const headOf = (k: Facing) =>
  k.startsWith('bed') ? (k.slice(3).toLowerCase() as Side) : undefined;

export const NEEDS = Object.fromEntries(
  (Object.keys(FACING) as Facing[]).map((k) => {
    const off = k.replace(/^(not|bed)/, '').toLowerCase();
    const on = (s: Side, i: number) =>
      k === 'all' ||
      k === s ||
      (k === 'across' && i % 2 === 1) ||
      (k === 'along' && i % 2 === 0) ||
      (off !== k && s !== off);
    return [k, SIDES.filter(on)];
  }),
) as Record<Facing, Side[]>;

export const DOORS = {
  hingeStart: 'Door, hinge at start',
  hingeEnd: 'Door, hinge at end',
  open: 'Opening or sliding door',
  glazing: 'Window',
} as const;
export type DoorKind = keyof typeof DOORS;

export interface Item {
  name: string;
  width: number;
  depth: number;
  x: number;
  y: number;
  clearance: number;
  facing: Facing;
}
export interface Door {
  wall: Side;
  kind: DoorKind;
  at: number;
  width: number;
}

export const rectOf = (t: Item): Rect => ({ x: t.x, y: t.y, w: t.width, h: t.depth });
export const needs = (t: Item): Side[] => (t.clearance > 0 ? NEEDS[t.facing] : []);

const zone = (r: Rect, s: Side, d: number): Rect =>
  flat(s)
    ? { x: r.x, y: s === 'top' ? r.y - d : r.y + r.h, w: r.w, h: d }
    : { x: s === 'left' ? r.x - d : r.x + r.w, y: r.y, w: d, h: r.h };

export const wallLength = (w: Side, W: number, H: number) => (flat(w) ? W : H);
export const onWall = (w: Side, W: number, H: number, u: number, v: number): [number, number] =>
  flat(w) ? [u, w === 'top' ? v : H - v] : [w === 'left' ? v : W - v, u];

export function wallRect(
  w: Side,
  W: number,
  H: number,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
): Rect {
  const [a, b] = onWall(w, W, H, u0, v0);
  const [c, d] = onWall(w, W, H, u1, v1);
  return { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) };
}

export const swings = (d: Door) => d.kind === 'hingeStart' || d.kind === 'hingeEnd';
export function inSwing(d: Door, W: number, H: number, r: Rect, e: number): boolean {
  const q = wallRect(d.wall, W, H, d.at, d.at + d.width, 0, d.width);
  const [x0, y0] = [Math.max(q.x, r.x), Math.max(q.y, r.y)];
  const [x1, y1] = [Math.min(q.x + q.w, r.x + r.w), Math.min(q.y + q.h, r.y + r.h)];
  if (x1 - x0 <= e || y1 - y0 <= e) return false;
  const [hx, hy] = onWall(d.wall, W, H, d.kind === 'hingeEnd' ? d.at + d.width : d.at, 0);
  const dx = Math.max(x0 - hx, 0, hx - x1);
  const dy = Math.max(y0 - hy, 0, hy - y1);
  return Math.hypot(dx, dy) < d.width - e;
}
function gapFrom(r: Rect, s: Side, others: Rect[], skip: number, W: number, H: number) {
  const across = !flat(s);
  const back = s === 'left' || s === 'top';
  const edge = across ? (back ? r.x : r.x + r.w) : back ? r.y : r.y + r.h;
  let gap = Math.max(0, back ? edge : (across ? W : H) - edge);
  let by = -1;
  others.forEach((o, k) => {
    if (k === skip) return;
    const side = across
      ? Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y)
      : Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x);
    if (side <= E) return;
    const [a, b] = across ? [o.x, o.x + o.w] : [o.y, o.y + o.h];
    if (back ? a >= edge - E : b <= edge + E) return;
    const d = Math.max(0, back ? edge - b : a - edge);
    if (d < gap - E) {
      gap = d;
      by = k;
    }
  });
  return { gap, by };
}

const E = 1e-9;
const hit = (a: Rect, b: Rect, e = E) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > e &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > e;
export const clash = (a: Door, b: Door, e = E) =>
  a.wall === b.wall && Math.min(a.at + a.width, b.at + b.width) - Math.max(a.at, b.at) > e;
function settle(W: number, H: number, items: Item[], doors: Door[], tol: number) {
  const edge = (d: Door) => wallRect(d.wall, W, H, d.at, d.at + d.width, 0, 0);
  const [X, Y] = snappers([...items.map(rectOf), ...doors.map(edge)], tol, W, H);
  return {
    items: items.map((t) => {
      const r = moved(rectOf(t), X, Y);
      return { ...t, x: r.x, y: r.y, width: r.w, depth: r.h };
    }),
    doors: doors.map((d) => {
      const U = flat(d.wall) ? X : Y;
      return { ...d, at: U(d.at), width: U(d.at + d.width) - U(d.at) };
    }),
  };
}

/** The part of a piece that needs clearance on side `s`. Beside a bed's head, furniture
 * within the first third of its length may stand there. */
function flank(t: Item, r: Rect, s: Side, rects: Rect[], e: number): Rect {
  const head = headOf(t.facing);
  if (!head || (SIDES.indexOf(head) + SIDES.indexOf(s)) % 2 === 0) return r;
  const [p, n] = flat(head) ? (['y', 'h'] as const) : (['x', 'w'] as const);
  const low = head === 'top' || head === 'left';
  const z = zone(r, s, t.clearance);
  let cut = 0;
  for (const o of rects) {
    if (o === r || !hit(o, z)) continue;
    const end = low ? o[p] + o[n] - r[p] : r[p] + r[n] - o[p];
    if (end <= r[n] / 3 + e) cut = Math.max(cut, end);
  }
  return { ...r, [p]: low ? r[p] + cut : r[p], [n]: r[n] - cut };
}

export type IssueKind = 'outside' | 'overlap' | 'clearance' | 'door' | 'unreachable';
export interface Issue {
  kind: IssueKind;
  item: number;
  other: number;
  door: number;
  side?: Side;
  need?: number;
  have?: number;
}

export type Report = ReturnType<typeof inspect>;

const axis = (vs: number[], lo: number, hi: number) =>
  [lo, hi, ...vs.filter((v) => v > lo && v < hi)]
    .sort((a, b) => a - b)
    .filter((v, i, s) => i === 0 || v - s[i - 1] > 1e-9);
const axes = (bs: Rect[], g: number, W: number, H: number) => [
  axis(
    bs.flatMap((b) => [b.x, b.x + b.w]),
    g,
    W - g,
  ),
  axis(
    bs.flatMap((b) => [b.y, b.y + b.h]),
    g,
    H - g,
  ),
];
function grid(xs: number[], ys: number[], blocks: Rect[], e: number): Uint8Array {
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const free = new Uint8Array(Math.max(0, nx * ny)).fill(1);
  for (const b of blocks) {
    let i0 = 0;
    while (i0 < nx && xs[i0 + 1] <= b.x + e) i0++;
    for (let j = 0; j < ny; j++) {
      if (ys[j + 1] <= b.y + e || ys[j] >= b.y + b.h - e) continue;
      for (let i = i0; i < nx && xs[i] < b.x + b.w - e; i++) free[j * nx + i] = 0;
    }
  }
  return free;
}
export function largestOpen(W: number, H: number, blocks: Rect[], e = E): Rect {
  const [xs, ys] = axes(blocks, 0, W, H);
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const free = grid(xs, ys, blocks, e);
  const top = new Int32Array(nx);
  let best: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let most = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) if (!free[j * nx + i]) top[i] = j + 1;
    const stack: number[] = [];
    for (let i = 0; i <= nx; i++) {
      const t = i < nx ? top[i] : j + 1;
      let from = i;
      while (stack.length && stack[stack.length - 1] <= t) {
        const up = stack.pop()!;
        from = stack.pop()!;
        const [w, h] = [xs[i] - xs[from], ys[j + 1] - ys[up]];
        if (w * h > most + 1e-12) {
          most = w * h;
          best = { x: xs[from], y: ys[up], w, h };
        }
      }
      if (t <= j) stack.push(from, t);
    }
  }
  return best;
}
function reachable(
  W: number,
  H: number,
  rects: Rect[],
  flanks: [Side, Rect][][],
  doors: Door[],
  ways: number[],
  walk: number,
  tol: number,
) {
  const g = Math.max(walk / 4, (walk - tol) / 2 - 1e-6);
  const none = { items: rects.map(() => false), doors: ways.map(() => false), cells: [] as Rect[] };
  if (W < 2 * g || H < 2 * g) return none;
  const blocks = rects.map((b) => ({ x: b.x - g, y: b.y - g, w: b.w + 2 * g, h: b.h + 2 * g }));
  const [xs, ys] = axes(blocks, g, W, H);
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const free = grid(xs, ys, blocks, E);
  const cell = (c: number): Rect => {
    const [i, j] = [c % nx, Math.floor(c / nx)];
    return { x: xs[i], y: ys[j], w: xs[i + 1] - xs[i], h: ys[j + 1] - ys[j] };
  };
  const e = Math.min(E * 100, g / 10);
  const touch = (a: Rect, b: Rect) => hit(a, b, e);
  const band = walk * 0.02;
  const entry = ways.map((k) => {
    const d = doors[k];
    const inset = Math.min(g, d.width / 2 - band);
    return wallRect(d.wall, W, H, d.at + inset, d.at + d.width - inset, g, g + band);
  });
  const seen = new Uint8Array(nx * ny);
  const stack: number[] = [];
  for (let c = 0; c < nx * ny; c++)
    if (free[c] && touch(cell(c), entry[0])) {
      seen[c] = 1;
      stack.push(c);
    }
  const got: Rect[] = [];
  while (stack.length) {
    const c = stack.pop()!;
    got.push(cell(c));
    const i = c % nx;
    for (const n of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx])
      if (n >= 0 && n < nx * ny && free[n] && !seen[n]) {
        seen[n] = 1;
        stack.push(n);
      }
  }
  const near = (b: Rect) => got.some((c) => touch(c, b));
  return {
    doors: entry.map(near),
    items: rects.map((r, k) => {
      const want: [Side, Rect][] = flanks[k].length ? flanks[k] : SIDES.map((s) => [s, r]);
      return want.some(([s, b]) => {
        const along = flat(s)
          ? { ...b, x: b.x - g / 2, w: b.w + g }
          : { ...b, y: b.y - g / 2, h: b.h + g };
        return near(zone(along, s, g + band));
      });
    }),
    cells: got,
  };
}

export function inspect(
  W: number,
  H: number,
  rawItems: Item[],
  rawDoors: Door[],
  walk: number,
  approach: number,
  unit = 'm',
) {
  const e = tolerance(unit);
  const { items, doors } = settle(W, H, rawItems, rawDoors, e);
  const rects = items.map(rectOf);
  const room = { x: 0, y: 0, w: W, h: H };
  const issues: Issue[] = [];
  const add = (kind: IssueKind, item: number, more: Partial<Issue> = {}) =>
    issues.push({ kind, item, other: -1, door: -1, ...more });

  rects.forEach((r, i) => {
    if (r.x < -E || r.y < -E || r.x + r.w > W + E || r.y + r.h > H + E) add('outside', i);
  });
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++)
      if (hit(rects[i], rects[j])) add('overlap', i, { other: j });

  const flanks = rects.map((r, i) =>
    needs(items[i]).map((s): [Side, Rect] => [s, flank(items[i], r, s, rects, e)]),
  );
  const gaps = rects.map((r, i) => {
    const out = {} as Record<Side, number>;
    const need = items[i].clearance;
    for (const s of SIDES) {
      const f = flanks[i].find((q) => q[0] === s);
      const { gap, by } = gapFrom(f ? f[1] : r, s, rects, i, W, H);
      out[s] = gap;
      if (f && gap < need - e && !(by >= 0 && hit(r, rects[by])))
        add('clearance', i, { other: by, side: s, need, have: gap });
    }
    return out;
  });

  doors.forEach((d, k) => {
    if (d.kind === 'glazing') return;
    const front = wallRect(d.wall, W, H, d.at, d.at + d.width, 0, approach);
    rects.forEach((r, i) => {
      if ((swings(d) && inSwing(d, W, H, r, e)) || (approach > 0 && hit(front, r, e)))
        add('door', i, { door: k });
    });
  });

  const ways = doors.flatMap((d, k) => (d.kind === 'glazing' ? [] : [k]));
  let reach: boolean[] | null = null;
  let cells: Rect[] = [];
  if (walk > 0 && ways.length) {
    const got = reachable(W, H, rects, flanks, doors, ways, walk, e);
    reach = got.items;
    cells = got.cells;
    got.doors.forEach((ok, n) => {
      if (!ok && (n === 0 || got.doors[0])) add('unreachable', -1, { door: ways[n], need: walk });
    });
    if (got.doors[0])
      got.items.forEach((ok, i) => {
        if (!ok && !issues.some((q) => q.item === i && q.kind === 'clearance'))
          add('unreachable', i, { need: walk });
      });
  }

  const inside = rects
    .filter((r) => overlap(r, room) > 0)
    .map((r) => {
      const [x, y] = [Math.max(0, r.x), Math.max(0, r.y)];
      return { x, y, w: Math.min(W, r.x + r.w) - x, h: Math.min(H, r.y + r.h) - y };
    });
  return {
    issues,
    gaps,
    used: Math.min(W * H, unionArea(inside)),
    open: largestOpen(W, H, inside),
    reach,
    walk: cells,
    items,
    doors,
    zones: flanks.map((f, i) =>
      f.map(([side, r]) => ({ side, r: zone(r, side, items[i].clearance) })),
    ),
  };
}
export function turned(t: Item): Item {
  const turn = (s: Side) => SIDES[(SIDES.indexOf(s) + 1) % 4];
  const want = NEEDS[t.facing].map(turn);
  const bed = !!headOf(t.facing);
  const facing = (Object.keys(NEEDS) as Facing[]).find(
    (k) =>
      !!headOf(k) === bed &&
      NEEDS[k].length === want.length &&
      want.every((s) => NEEDS[k].includes(s)),
  )!;
  return {
    ...t,
    width: t.depth,
    depth: t.width,
    x: t.x + (t.width - t.depth) / 2,
    y: t.y + (t.depth - t.width) / 2,
    facing,
  };
}
export function swingPath(
  d: Door,
  W: number,
  H: number,
  X: (v: number) => number,
  Y: (v: number) => number,
  k: number,
) {
  const [u, v] = d.kind === 'hingeEnd' ? [d.at + d.width, d.at] : [d.at, d.at + d.width];
  const [h, l, j] = [
    onWall(d.wall, W, H, u, 0),
    onWall(d.wall, W, H, u, d.width),
    onWall(d.wall, W, H, v, 0),
  ];
  const cross = (l[0] - h[0]) * (j[1] - h[1]) - (l[1] - h[1]) * (j[0] - h[0]);
  const p = (q: [number, number]) => `${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`;
  const r = (d.width * k).toFixed(1);
  const arc = `A${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${p(j)}`;
  const leaf = `M${p(h)}L${p(l)}`;
  return { leaf, arc: `M${p(l)}${arc}`, area: `${leaf}${arc}Z` };
}

export const doorName = (d: Door, k: number) =>
  `${d.kind === 'glazing' ? 'Window' : swings(d) ? 'Door' : 'Opening'} ${k + 1}`;

export function say(q: Issue, names: string[], doors: Door[], unit: string): string {
  const a = names[q.item];
  const d = (v: number) => `${num(v)} ${unit}`;
  switch (q.kind) {
    case 'outside':
      return `${a} extends past a wall.`;
    case 'overlap':
      return `${a} overlaps ${names[q.other]}.`;
    case 'clearance':
      return `${a} needs ${d(q.need!)} on its ${q.side} side but has ${d(q.have!)} to ${q.other < 0 ? 'the wall' : names[q.other]}.`;
    case 'door':
      return swings(doors[q.door])
        ? `${a} is in the way of ${doorName(doors[q.door], q.door)}.`
        : `${a} blocks ${doorName(doors[q.door], q.door)}.`;
    default:
      return q.item < 0
        ? `No ${d(q.need!)} path ${q.door === doors.findIndex((x) => x.kind !== 'glazing') ? 'leads in from' : 'reaches'} ${doorName(doors[q.door], q.door)}.`
        : `No ${d(q.need!)} path reaches ${a}.`;
  }
}
export function bedside(t: Item, items: Item[], W: number, H: number): Item {
  for (const b of items) {
    const head = headOf(b.facing);
    if (!head) continue;
    const [w, d] = flat(head) ? [t.width, t.depth] : [t.depth, t.width];
    const x = head === 'right' ? b.x + b.width - w : b.x;
    const y = head === 'bottom' ? b.y + b.depth - d : b.y;
    for (const far of [false, true]) {
      const r = flat(head)
        ? { x: far ? x + b.width : x - w, y, w, h: d }
        : { x, y: far ? y + b.depth : y - d, w, h: d };
      if (
        overlap(r, { x: 0, y: 0, w: W, h: H }) > w * d - 1e-6 &&
        !items.some((o) => hit(r, rectOf(o)))
      )
        return { ...t, width: w, depth: d, x: Math.max(0, r.x), y: Math.max(0, r.y) };
    }
  }
  return t;
}
