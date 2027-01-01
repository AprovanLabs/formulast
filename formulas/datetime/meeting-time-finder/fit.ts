import { DAY } from 'formulast';
import type { Span } from 'formulast/lib/clock';

/** How far a meeting reaches outside one working span. */
export const reach = (w: Span, s: number, e: number) =>
  (w.start > s ? w.start - s : 0) + (e > w.end ? e - w.end : 0);

/** The working span a meeting fits best, and how far outside it the meeting reaches. */
export function nearest(spans: Span[], s: number, e: number, from = 0) {
  let best = DAY;
  let at = -1;
  for (let k = from; k < spans.length; k++) {
    const w = spans[k];
    if (w.start - s >= best) break;
    const r = reach(w, s, e);
    if (r < best) {
      best = r;
      at = k;
    }
  }
  return { out: best, at };
}

export const personFit = (out: number, flex: number) =>
  out === 0 ? 100 : flex <= 0 ? 0 : Math.max(0, 100 * (1 - out / flex));

/** Halfway between the average fit and the worst fit. */
export function groupFit(fits: number[]) {
  let sum = 0;
  let low = 100;
  for (const x of fits) {
    sum += x;
    if (x < low) low = x;
  }
  return (sum / fits.length + low) / 2;
}
