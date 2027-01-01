import { down, fits, up } from '../_shared/units';

export const SWEEP = { full: 360, threeQuarter: 270, half: 180, quarter: 90, double: 720 };

/** Piece counts tried automatically, fewest first. */
export const COUNTS: Record<keyof typeof SWEEP, number[]> = {
  full: [1, 2, 4, 6, 8],
  threeQuarter: [1, 2, 3, 4, 6],
  half: [1, 2, 4, 6],
  quarter: [1, 2, 3, 4],
  double: [2, 4, 6, 8],
};

/**
 * The rectangle around one piece spanning `deg` degrees, centered on the vertical axis.
 * `inner` and `outer` are cutting radii and `seam` is added beside each straight edge.
 */
export function box(deg: number, inner: number, outer: number, seam: number) {
  if (deg >= 360 - 1e-9) return { w: 2 * outer, h: 2 * outer };
  const half = (deg * Math.PI) / 360;
  const xs: number[] = [0];
  const ys: number[] = [outer];
  if (half >= Math.PI / 2) {
    xs.push(outer);
    ys.push(0);
  }
  const [dx, dy] = [Math.sin(half), Math.cos(half)];
  for (const t of [inner, outer])
    for (const s of [0, seam]) {
      xs.push(t * dx + s * dy);
      ys.push(t * dy - s * dx);
    }
  return { w: 2 * Math.max(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

/** Lays `n` equal rectangles on the fabric in rows, trying both ways round. */
export function arrange(n: number, w: number, h: number, width: number) {
  let best: { across: number; w: number; h: number; length: number; turned: boolean } | null = null;
  for (const turned of [false, true]) {
    const [a, b] = turned ? [h, w] : [w, h];
    if (!fits(a, width)) continue;
    const across = Math.min(n, Math.max(1, down(width / a)));
    const length = up(n / across) * b;
    if (!best || !fits(best.length, length)) best = { across, w: a, h: b, length, turned };
  }
  return best;
}
