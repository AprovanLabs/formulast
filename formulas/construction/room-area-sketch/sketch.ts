// Union and difference of rectangles on a compressed grid.
import type { Rect } from 'formulast/lib/layout';
import { moved, type Side, snappers, tolerance } from '../_shared/w3-spaces-plan';

export const MOST = 16;
export const KINDS = { add: 'Add', subtract: 'Subtract', floor: 'Floor only' } as const;
export const CORNERS = {
  topRight: 'Top right',
  bottomRight: 'Bottom right',
  bottomLeft: 'Bottom left',
  topLeft: 'Top left',
} as const;
export type Kind = keyof typeof KINDS;
export type Corner = keyof typeof CORNERS;

export interface Shape {
  name: string;
  kind: Kind;
  width: number;
  depth: number;
  x: number;
  y: number;
}
export interface Notch {
  shape: string;
  corner: Corner;
  width: number;
  depth: number;
}

export const keyOf = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export const notchFits = (s: Shape, n: Notch, tol = 0) =>
  s.width - n.width > tol && s.depth - n.depth > tol;

/** The rectangle cut from a corner. */
export function notchRect(s: Shape, n: Notch): Rect {
  const right = n.corner === 'topRight' || n.corner === 'bottomRight';
  const low = n.corner === 'bottomRight' || n.corner === 'bottomLeft';
  return {
    x: right ? s.x + s.width - n.width : s.x,
    y: low ? s.y + s.depth - n.depth : s.y,
    w: n.width,
    h: n.depth,
  };
}

/** A shape as one or two rectangles. */
export function parts(s: Shape, n?: Notch): Rect[] {
  if (!n || !notchFits(s, n)) return [{ x: s.x, y: s.y, w: s.width, h: s.depth }];
  const c = notchRect(s, n);
  const band = {
    x: s.x,
    y: n.corner.startsWith('top') ? s.y + n.depth : s.y,
    w: s.width,
    h: s.depth - n.depth,
  };
  const leg = {
    x: n.corner.endsWith('Left') ? s.x + n.width : s.x,
    y: c.y,
    w: s.width - n.width,
    h: n.depth,
  };
  return [band, leg];
}

/** The outline of a shape, clockwise from the top left. */
export function outline(s: Shape, n?: Notch): [number, number][] {
  const [x0, y0, x1, y1] = [s.x, s.y, s.x + s.width, s.y + s.depth];
  if (!n || !notchFits(s, n))
    return [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
  const [a, b] = [n.width, n.depth];
  switch (n.corner) {
    case 'topRight':
      return [
        [x0, y0],
        [x1 - a, y0],
        [x1 - a, y0 + b],
        [x1, y0 + b],
        [x1, y1],
        [x0, y1],
      ];
    case 'bottomRight':
      return [
        [x0, y0],
        [x1, y0],
        [x1, y1 - b],
        [x1 - a, y1 - b],
        [x1 - a, y1],
        [x0, y1],
      ];
    case 'bottomLeft':
      return [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0 + a, y1],
        [x0 + a, y1 - b],
        [x0, y1 - b],
      ];
    default:
      return [
        [x0 + a, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0 + b],
        [x0 + a, y0 + b],
      ];
  }
}

export interface Wall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Which side of the floor the wall stands on. */
  side: Side;
}

export interface Sketch {
  floor: number;
  ceiling: number;
  perimeter: number;
  /** Area each shape adds or removes, counting earlier shapes of its kind first. */
  effect: number[];
  walls: Wall[];
  /** The floor as merged rectangles. */
  cells: Rect[];
  regions: number;
  box: Rect;
}

/** Shapes and notches with nearly equal edges moved together. */
export function settle(
  shapes: Shape[],
  notches: (Notch | undefined)[],
  tol: number,
): { shapes: Shape[]; notches: (Notch | undefined)[] } {
  const cuts = shapes.map((s, i) => {
    const n = notches[i];
    return n && notchFits(s, n, tol) ? n : undefined;
  });
  const all = shapes.flatMap((s, i) => parts(s, cuts[i]));
  const [X, Y] = snappers(all, tol);
  return {
    shapes: shapes.map((s) => {
      const r = moved({ x: s.x, y: s.y, w: s.width, h: s.depth }, X, Y);
      return { ...s, x: r.x, y: r.y, width: r.w, depth: r.h };
    }),
    notches: cuts.map((n, i) => {
      if (!n) return n;
      const r = moved(notchRect(shapes[i], n), X, Y);
      return { ...n, width: r.w, depth: r.h };
    }),
  };
}

function axis(vs: number[]): number[] {
  const s = vs.slice().sort((a, b) => a - b);
  return s.filter((v, i) => i === 0 || v - s[i - 1] > 1e-9);
}
function find(xs: number[], v: number): number {
  let [lo, hi] = [0, xs.length - 1];
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (xs[m] <= v) lo = m;
    else hi = m - 1;
  }
  return lo + 1 < xs.length && xs[lo + 1] - v < v - xs[lo] ? lo + 1 : lo;
}

/** The whole sketch, shared by the calculation and the drawing. */
export function plan(raw: Shape[], cuts: (Notch | undefined)[], unit: string) {
  const { shapes, notches } = settle(raw, cuts, tolerance(unit));
  const built = shapes.map((s, i) => ({ kind: s.kind, rects: parts(s, notches[i]) }));
  return { shapes, notches, built, sketch: sketch(built) };
}

function sketch(shapes: { kind: Kind; rects: Rect[] }[]): Sketch {
  const all = shapes.flatMap((s) => s.rects);
  const xs = axis(all.flatMap((r) => [r.x, r.x + r.w]));
  const ys = axis(all.flatMap((r) => [r.y, r.y + r.h]));
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const N = nx * ny;
  const area = (c: number) => {
    const [i, j] = [c % nx, Math.floor(c / nx)];
    return (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
  };
  const cover = shapes.map((s) => {
    const cells: number[] = [];
    for (const r of s.rects) {
      const [i0, i1, j0, j1] = [
        find(xs, r.x),
        find(xs, r.x + r.w),
        find(ys, r.y),
        find(ys, r.y + r.h),
      ];
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) cells.push(j * nx + i);
    }
    return cells;
  });
  const room = new Uint8Array(N);
  const ground = new Uint8Array(N);
  const effect = shapes.map(() => 0);
  const apply = (kind: Kind, grid: Uint8Array, to: number) =>
    shapes.forEach((s, k) => {
      if (s.kind !== kind) return;
      for (const c of cover[k])
        if (grid[c] !== to) {
          grid[c] = to;
          effect[k] += area(c);
        }
    });
  apply('add', room, 1);
  apply('subtract', room, 0);
  ground.set(room);
  apply('floor', ground, 0);

  let [floor, ceiling, x0, y0, x1, y1] = [0, 0, Infinity, Infinity, -Infinity, -Infinity];
  for (let c = 0; c < N; c++) {
    if (!room[c]) continue;
    ceiling += area(c);
    if (ground[c]) floor += area(c);
    const [i, j] = [c % nx, Math.floor(c / nx)];
    x0 = Math.min(x0, xs[i]);
    x1 = Math.max(x1, xs[i + 1]);
    y0 = Math.min(y0, ys[j]);
    y1 = Math.max(y1, ys[j + 1]);
  }

  const at = (i: number, j: number) =>
    i >= 0 && j >= 0 && i < nx && j < ny ? room[j * nx + i] : 0;
  const walls: Wall[] = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i < nx; ) {
      const d = at(i, j) - at(i, j - 1);
      let k = i + 1;
      if (d) {
        while (k < nx && at(k, j) - at(k, j - 1) === d) k++;
        walls.push({ x1: xs[i], y1: ys[j], x2: xs[k], y2: ys[j], side: d > 0 ? 'top' : 'bottom' });
      }
      i = k;
    }
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j < ny; ) {
      const d = at(i, j) - at(i - 1, j);
      let k = j + 1;
      if (d) {
        while (k < ny && at(i, k) - at(i - 1, k) === d) k++;
        walls.push({ x1: xs[i], y1: ys[j], x2: xs[i], y2: ys[k], side: d > 0 ? 'left' : 'right' });
      }
      j = k;
    }
  const perimeter = walls.reduce((t, w) => t + wallLength(w), 0);

  // Separate regions, joined along edges only.
  let regions = 0;
  const seen = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    if (!room[c] || seen[c]) continue;
    regions++;
    const stack = [c];
    seen[c] = 1;
    while (stack.length) {
      const q = stack.pop()!;
      const [i, j] = [q % nx, Math.floor(q / nx)];
      for (const [a, b] of [
        [i - 1, j],
        [i + 1, j],
        [i, j - 1],
        [i, j + 1],
      ])
        if (at(a, b) && !seen[b * nx + a]) {
          seen[b * nx + a] = 1;
          stack.push(b * nx + a);
        }
    }
  }

  // Merge floor cells into runs, then stack equal runs.
  const cells: Rect[] = [];
  let open = new Map<number, Rect>();
  for (let j = 0; j < ny; j++) {
    const next = new Map<number, Rect>();
    for (let i = 0; i < nx; ) {
      if (!ground[j * nx + i]) {
        i++;
        continue;
      }
      let k = i + 1;
      while (k < nx && ground[j * nx + k]) k++;
      const id = i * 1000 + k;
      let r = open.get(id);
      if (r) r.h = ys[j + 1] - r.y;
      else {
        r = { x: xs[i], y: ys[j], w: xs[k] - xs[i], h: ys[j + 1] - ys[j] };
        cells.push(r);
      }
      next.set(id, r);
      i = k;
    }
    open = next;
  }
  const box = ceiling > 0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 };
  return { floor, ceiling, perimeter, effect, walls, cells, regions, box };
}

export const wallLength = (w: Wall) => Math.abs(w.x2 - w.x1) + Math.abs(w.y2 - w.y1);

/** Where to write a shape's name: the middle of its largest part. */
export function anchor(s: Shape, n?: Notch): Rect {
  return parts(s, n).reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
}
