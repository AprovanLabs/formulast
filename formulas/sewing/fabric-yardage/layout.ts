import { fits } from '../_shared/units';

export interface Piece {
  name: string;
  w: number;
  h: number;
  turned: boolean;
  order: number;
}
export interface Placed extends Piece {
  row: number;
  x: number;
  y: number;
}

/** First-fit decreasing height: longest pieces first, each in the first row with room. */
export function shelve(pieces: Piece[], width: number) {
  const sorted = pieces.slice().sort((a, b) => b.h - a.h || b.w - a.w || a.order - b.order);
  const rows: { y: number; used: number }[] = [];
  const placed: Placed[] = [];
  let length = 0;
  for (const p of sorted) {
    let r = 0;
    while (r < rows.length && !fits(rows[r].used + p.w, width)) r++;
    if (r === rows.length) {
      rows.push({ y: length, used: 0 });
      length += p.h;
    }
    placed.push({ ...p, row: r + 1, x: rows[r].used, y: rows[r].y });
    rows[r].used += p.w;
  }
  return { placed, length, rows: rows.length };
}

const turn = (p: Piece): Piece => ({ ...p, w: p.h, h: p.w, turned: !p.turned });

/** Tries three fixed ways of turning the pieces and keeps the shortest layout. */
export function bestLayout(pieces: Piece[], width: number, rotate: boolean) {
  if (!rotate) return shelve(pieces, width);
  const ways = [
    (p: Piece) => (fits(p.w, width) ? p : turn(p)),
    (p: Piece) => {
      const q = p.h > p.w ? turn(p) : p;
      return fits(q.w, width) ? q : turn(q);
    },
    (p: Piece) => (p.w > p.h ? turn(p) : p),
  ];
  let best = shelve(pieces.map(ways[0]), width);
  for (const way of ways.slice(1)) {
    const next = shelve(pieces.map(way), width);
    if (!fits(best.length, next.length)) best = next;
  }
  return best;
}
