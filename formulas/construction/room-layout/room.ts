// Geometry and checks for furniture in a rectangular room. y grows downward.
import { overlap, type Rect, unionArea } from 'formulast/lib/layout';
import { num } from '../_shared/w3-spaces-plan';

export const MOST = 20;
export const MOST_DOORS = 8;

export type Side = 'top' | 'right' | 'bottom' | 'left';
export const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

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
} as const;
export type Facing = keyof typeof FACING;

export const NEEDS: Record<Facing, Side[]> = {
  bottom: ['bottom'],
  top: ['top'],
  left: ['left'],
  right: ['right'],
  all: SIDES,
  across: ['left', 'right'],
  along: ['top', 'bottom'],
  notTop: ['right', 'bottom', 'left'],
  notBottom: ['top', 'right', 'left'],
  notLeft: ['top', 'right', 'bottom'],
  notRight: ['top', 'bottom', 'left'],
};

export const WALLS = { top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' } as const;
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

export function zone(r: Rect, s: Side, d: number): Rect {
  if (s === 'top') return { x: r.x, y: r.y - d, w: r.w, h: d };
  if (s === 'bottom') return { x: r.x, y: r.y + r.h, w: r.w, h: d };
  if (s === 'left') return { x: r.x - d, y: r.y, w: d, h: r.h };
  return { x: r.x + r.w, y: r.y, w: d, h: r.h };
}

export const wallLength = (w: Side, W: number, H: number) =>
  w === 'top' || w === 'bottom' ? W : H;

/** A point `u` along a wall and `v` into the room. */
export function onWall(w: Side, W: number, H: number, u: number, v: number): [number, number] {
  if (w === 'top') return [u, v];
  if (w === 'bottom') return [u, H - v];
  if (w === 'left') return [v, u];
  return [W - v, u];
}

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
export const hingeAt = (d: Door) => (d.kind === 'hingeEnd' ? d.at + d.width : d.at);

/** The hinge, the tip of the open leaf, and the far jamb. */
export function swing(d: Door, W: number, H: number) {
  const h = hingeAt(d);
  const far = d.kind === 'hingeEnd' ? d.at : d.at + d.width;
  return {
    hinge: onWall(d.wall, W, H, h, 0),
    leaf: onWall(d.wall, W, H, h, d.width),
    jamb: onWall(d.wall, W, H, far, 0),
  };
}

/** Whether a rectangle enters the quarter circle a door sweeps. */
export function inSwing(d: Door, W: number, H: number, r: Rect, e: number): boolean {
  const q = wallRect(d.wall, W, H, d.at, d.at + d.width, 0, d.width);
  const [x0, y0] = [Math.max(q.x, r.x), Math.max(q.y, r.y)];
  const [x1, y1] = [Math.min(q.x + q.w, r.x + r.w), Math.min(q.y + q.h, r.y + r.h)];
  if (x1 - x0 <= e || y1 - y0 <= e) return false;
  const [hx, hy] = onWall(d.wall, W, H, hingeAt(d), 0);
  const dx = Math.max(x0 - hx, 0, hx - x1);
  const dy = Math.max(y0 - hy, 0, hy - y1);
  return Math.hypot(dx, dy) < d.width - e;
}

/** Clear distance from one side of `r` to the nearest wall or item facing it. */
export function gapFrom(
  r: Rect,
  s: Side,
  others: Rect[],
  skip: number,
  W: number,
  H: number,
  e: number,
) {
  const across = s === 'left' || s === 'right';
  const back = s === 'left' || s === 'top';
  const edge = across ? (back ? r.x : r.x + r.w) : back ? r.y : r.y + r.h;
  let gap = Math.max(0, back ? edge : (across ? W : H) - edge);
  let by = -1;
  others.forEach((o, k) => {
    if (k === skip) return;
    const side = across
      ? Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y)
      : Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x);
    if (side <= e) return;
    const [a, b] = across ? [o.x, o.x + o.w] : [o.y, o.y + o.h];
    // Items wholly behind this edge don't block the way out.
    if (back ? a >= edge - e : b <= edge + e) return;
    const d = Math.max(0, back ? edge - b : a - edge);
    if (d < gap - e) {
      gap = d;
      by = k;
    }
  });
  return { gap, by };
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

export interface Report {
  issues: Issue[];
  gaps: Record<Side, number>[];
  used: number;
  open: Rect;
  /** Whether each item can be reached, or null when not checked. */
  reach: boolean[] | null;
  /** Floor a person can stand on, as the area their center can reach. */
  walk: Rect[];
}

function axis(vs: number[], lo: number, hi: number): number[] {
  const s = [lo, hi, ...vs.filter((v) => v > lo && v < hi)].sort((a, b) => a - b);
  return s.filter((v, i) => i === 0 || v - s[i - 1] > 1e-9);
}

/** Cells of a compressed grid that no rectangle covers. */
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

/** The largest empty rectangle, by the histogram method over the compressed grid. */
export function largestOpen(W: number, H: number, blocks: Rect[], e: number): Rect {
  const xs = axis(
    blocks.flatMap((b) => [b.x, b.x + b.w]),
    0,
    W,
  );
  const ys = axis(
    blocks.flatMap((b) => [b.y, b.y + b.h]),
    0,
    H,
  );
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const free = grid(xs, ys, blocks, e);
  const top = new Int32Array(nx);
  let best: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let most = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) if (!free[j * nx + i]) top[i] = j + 1;
    // Runs as pairs of the column they start at and the row they reach up to.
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

/**
 * Where the center of a square of side `walk` can go from the first doorway. Growing every
 * obstacle by half the walkway on each axis is exact for straight passages and slightly
 * cautious around corners.
 */
function reachable(
  W: number,
  H: number,
  items: Item[],
  rects: Rect[],
  doors: Door[],
  ways: number[],
  walk: number,
  e: number,
) {
  const r = walk / 2;
  // A hair of slack keeps a passage of exactly the walkway width open.
  const g = r - Math.max(e * 10, walk * 1e-4);
  const none = { items: items.map(() => false), doors: ways.map(() => false), cells: [] as Rect[] };
  if (W < 2 * g || H < 2 * g) return none;
  const blocks = rects.map((b) => ({ x: b.x - g, y: b.y - g, w: b.w + 2 * g, h: b.h + 2 * g }));
  const xs = axis(
    blocks.flatMap((b) => [b.x, b.x + b.w]),
    g,
    W - g,
  );
  const ys = axis(
    blocks.flatMap((b) => [b.y, b.y + b.h]),
    g,
    H - g,
  );
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const free = grid(xs, ys, blocks, e);
  const cell = (c: number): Rect => {
    const [i, j] = [c % nx, Math.floor(c / nx)];
    return { x: xs[i], y: ys[j], w: xs[i + 1] - xs[i], h: ys[j + 1] - ys[j] };
  };
  const touch = (a: Rect, b: Rect) =>
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > e &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > e;
  const band = Math.max(walk * 0.02, e * 100);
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
    items: items.map((t, k) => {
      const want = needs(t);
      // Stand beside a side, within reach of it.
      return (want.length ? want : SIDES).some((s) => {
        const b = rects[k];
        const along =
          s === 'top' || s === 'bottom'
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
  items: Item[],
  doors: Door[],
  walk: number,
  approach: number,
): Report {
  const e = 1e-7 * Math.max(W, H);
  const rects = items.map(rectOf);
  const room = { x: 0, y: 0, w: W, h: H };
  const issues: Issue[] = [];
  const add = (kind: IssueKind, item: number, more: Partial<Issue> = {}) =>
    issues.push({ kind, item, other: -1, door: -1, ...more });
  const hit = (a: Rect, b: Rect) =>
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > e &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > e;

  rects.forEach((r, i) => {
    if (r.x < -e || r.y < -e || r.x + r.w > W + e || r.y + r.h > H + e) add('outside', i);
  });
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++)
      if (hit(rects[i], rects[j])) add('overlap', i, { other: j });

  const gaps = rects.map((r, i) => {
    const out = {} as Record<Side, number>;
    const want = needs(items[i]);
    for (const s of SIDES) {
      const { gap, by } = gapFrom(r, s, rects, i, W, H, e);
      out[s] = gap;
      if (want.includes(s) && gap < items[i].clearance - e && !(by >= 0 && hit(r, rects[by])))
        add('clearance', i, { other: by, side: s, need: items[i].clearance, have: gap });
    }
    return out;
  });

  doors.forEach((d, k) => {
    if (d.kind === 'glazing') return;
    const front = wallRect(d.wall, W, H, d.at, d.at + d.width, 0, approach);
    rects.forEach((r, i) => {
      if ((swings(d) && inSwing(d, W, H, r, e)) || (approach > 0 && hit(front, r)))
        add('door', i, { door: k });
    });
  });

  const ways = doors.flatMap((d, k) => (d.kind === 'glazing' ? [] : [k]));
  let reach: boolean[] | null = null;
  let cells: Rect[] = [];
  if (walk > 0 && ways.length) {
    const got = reachable(W, H, items, rects, doors, ways, walk, e);
    reach = got.items;
    cells = got.cells;
    got.doors.forEach((ok, n) => {
      if (!ok && (n === 0 || got.doors[0])) add('unreachable', -1, { door: ways[n], need: walk });
    });
    if (got.doors[0])
      got.items.forEach((ok, i) => {
        // A piece already short of clearance has its problem listed.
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
    open: largestOpen(W, H, inside, e),
    reach,
    walk: cells,
  };
}

/** Turns an item a quarter turn clockwise about its center. */
export function turned(t: Item): Item {
  const turn = (s: Side) => SIDES[(SIDES.indexOf(s) + 1) % 4];
  const want = NEEDS[t.facing].map(turn);
  const facing = (Object.keys(NEEDS) as Facing[]).find(
    (k) => NEEDS[k].length === want.length && want.every((s) => NEEDS[k].includes(s)),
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

/** An SVG path for the quarter circle a door sweeps, mapped through `X` and `Y`. */
export function swingPath(
  d: Door,
  W: number,
  H: number,
  X: (v: number) => number,
  Y: (v: number) => number,
  k: number,
) {
  const { hinge: h, leaf: l, jamb: j } = swing(d, W, H);
  const cross = (l[0] - h[0]) * (j[1] - h[1]) - (l[1] - h[1]) * (j[0] - h[0]);
  const p = (q: [number, number]) => `${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`;
  const r = (d.width * k).toFixed(1);
  return {
    leaf: `M${p(h)}L${p(l)}`,
    arc: `M${p(l)}A${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${p(j)}`,
    area: `M${p(h)}L${p(l)}A${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${p(j)}Z`,
  };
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
