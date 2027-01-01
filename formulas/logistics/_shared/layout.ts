import { f } from 'formulast';
import { byUnits, down, type Units } from './units';

/** A grid of identical rectangles on the floor. `x` runs along the length, `y` across the width. */
export interface Block {
  x: number;
  y: number;
  along: number;
  across: number;
  length: number;
  width: number;
}
export interface Layout {
  count: number;
  blocks: Block[];
}

const grid = (x: number, y: number, L: number, W: number, l: number, w: number): Block => ({
  x,
  y,
  along: down(L / l),
  across: down(W / w),
  length: l,
  width: w,
});
const size = (b: Block) => b.along * b.across;
const make = (...blocks: Block[]): Layout => ({
  count: blocks.reduce((t, b) => t + size(b), 0),
  blocks: blocks.filter((b) => size(b) > 0),
});

/** Split points worth trying. Past a few hundred rows a coarser sample keeps the work bounded. */
function* cuts(n: number) {
  const stride = Math.max(1, Math.ceil(n / 300));
  for (let k = stride; k <= n; k += stride) yield k;
}

/**
 * The most rectangles of size l × w that fit on an L × W floor in one grid or in two grids
 * turned at right angles to each other. Ties go to the simpler pattern.
 */
export function bestLayout(L: number, W: number, l: number, w: number, turn = true): Layout {
  let best = make(grid(0, 0, L, W, l, w));
  if (!turn || l === w) return best;
  const other = make(grid(0, 0, L, W, w, l));
  if (other.count > best.count) best = other;
  const limit = down((L * W) / (l * w));
  for (const [a, b] of [
    [l, w],
    [w, l],
  ]) {
    const across = down(W / b);
    const restAcross = down(W / a);
    if (across && restAcross)
      for (const k of cuts(down(L / a))) {
        if (best.count >= limit) return best;
        const rest = down((L - k * a) / b);
        if (k * across + rest * restAcross > best.count)
          best = make(grid(0, 0, k * a, W, a, b), grid(k * a, 0, L - k * a, W, b, a));
      }
    const along = down(L / a);
    const restAlong = down(L / b);
    if (along && restAlong)
      for (const k of cuts(down(W / b))) {
        if (best.count >= limit) return best;
        const rest = down((W - k * b) / a);
        if (k * along + rest * restAlong > best.count)
          best = make(grid(0, 0, L, k * b, a, b), grid(0, k * b, L, W - k * b, b, a));
      }
  }
  return best;
}

/** The layout as table rows, in the caller's units. */
export const layoutRows = (layout: Layout, len: (cm: number) => number) =>
  layout.blocks.map((b) => ({
    along: b.along,
    across: b.across,
    length: len(b.length),
    width: len(b.width),
    fromEnd: len(b.x),
    fromSide: len(b.y),
  }));

export function layoutFields(first: Units) {
  const u = byUnits(first);
  return {
    floorLength: u.out('Floor length', 'cm', 'in', 1),
    floorWidth: u.out('Floor width', 'cm', 'in', 1),
    layout: f.table({
      label: 'Layout of one layer',
      help: 'Each row is a block of items facing the same way.',
      columns: {
        along: f.integer({ label: 'Along' }),
        across: f.integer({ label: 'Across' }),
        length: u.out('Item length', 'cm', 'in', 1),
        width: u.out('Item width', 'cm', 'in', 1),
        fromEnd: u.out('From end', 'cm', 'in', 1),
        fromSide: u.out('From side', 'cm', 'in', 1),
      },
    }),
  };
}
