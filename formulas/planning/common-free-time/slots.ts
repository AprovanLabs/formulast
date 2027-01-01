import type { Span } from 'formulast/lib/clock';

export interface Slot extends Span {
  /** Indexes of the people free for the whole slot. */
  who: number[];
}

/**
 * Non-overlapping slots in one open window, earliest first. `free[p]` holds person p's free
 * spans inside the window, sorted. A slot starts at the first moment when at least `need`
 * people, including everyone in `must`, are free for `length` seconds, and lasts while that
 * whole group stays free.
 */
export function findSlots(
  open: Span,
  free: Span[][],
  need: number,
  length: number,
  must: boolean[],
): Slot[] {
  const starts = new Set<number>([open.start]);
  for (const spans of free) for (const s of spans) starts.add(s.start);
  const order = [...starts].sort((a, b) => a - b);
  const at = free.map(() => 0);
  const out: Slot[] = [];
  let t = open.start;
  let k = 0;
  while (t + length <= open.end) {
    const who: number[] = [];
    let end = open.end;
    let ok = true;
    for (let p = 0; p < free.length; p++) {
      const spans = free[p];
      let i = at[p];
      while (i < spans.length && spans[i].end <= t) i++;
      at[p] = i;
      const s = spans[i];
      if (s && s.start <= t && s.end >= t + length) {
        who.push(p);
        if (s.end < end) end = s.end;
      } else if (must[p]) {
        ok = false;
        break;
      }
    }
    if (ok && who.length >= need) {
      out.push({ start: t, end, who });
      t = end;
    } else {
      while (k < order.length && order[k] <= t) k++;
      if (k === order.length) break;
      t = order[k];
    }
  }
  return out;
}
