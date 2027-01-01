import { down } from '../_shared/press';

export interface Block {
  x: number;
  y: number;
  cols: number;
  rows: number;
  w: number;
  h: number;
  turned: boolean;
}
export interface Layout {
  count: number;
  blocks: Block[];
}

const fit = (room: number, size: number, gap: number) =>
  Math.max(0, down((room + gap) / (size + gap)));
const span = (n: number, size: number, gap: number) => (n ? n * size + (n - 1) * gap : 0);
const MAX_SPLITS = 2000;

/** Finds the fullest grid of equal cells, optionally adding one turned block beside or below it. */
export function bestLayout(
  W: number,
  H: number,
  w: number,
  h: number,
  gap: number,
  mode: 'fixed' | 'turn' | 'mixed',
): Layout {
  const grid = (x: number, y: number, rw: number, rh: number, turned: boolean): Block => {
    const [bw, bh] = turned ? [h, w] : [w, h];
    return { x, y, cols: fit(rw, bw, gap), rows: fit(rh, bh, gap), w: bw, h: bh, turned };
  };
  let best: Layout = { count: 0, blocks: [] };
  const offer = (...bs: Block[]) => {
    const blocks = bs.filter((b) => b.cols * b.rows > 0);
    const count = blocks.reduce((t, b) => t + b.cols * b.rows, 0);
    if (count > best.count) best = { count, blocks };
  };
  offer(grid(0, 0, W, H, false));
  if (mode === 'fixed' || w === h) return best;
  offer(grid(0, 0, W, H, true));
  if (mode !== 'mixed') return best;
  for (const turned of [false, true]) {
    const a = grid(0, 0, W, H, turned);
    for (let c = 1; c <= Math.min(a.cols, MAX_SPLITS); c++) {
      const x = span(c, a.w, gap) + gap;
      if (x < W) offer({ ...a, cols: c }, grid(x, 0, W - x, H, !turned));
    }
    for (let r = 1; r <= Math.min(a.rows, MAX_SPLITS); r++) {
      const y = span(r, a.h, gap) + gap;
      if (y < H) offer({ ...a, rows: r }, grid(0, y, W, H - y, !turned));
    }
  }
  return best;
}

/** Width and height the layout occupies. */
export function extent(l: Layout, gap: number) {
  let w = 0;
  let h = 0;
  for (const b of l.blocks) {
    w = Math.max(w, b.x + span(b.cols, b.w, gap));
    h = Math.max(h, b.y + span(b.rows, b.h, gap));
  }
  return { w, h };
}
