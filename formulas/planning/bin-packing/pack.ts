// One-dimensional bin packing over whole-number sizes.

/** Most inner steps the exact search spends. */
const WORK = 120_000;

export interface Packing {
  bins: number[][];
  bound: number;
  optimal: boolean;
}

const up = (x: number, c: number) => {
  const r = x % c;
  return (x - r) / c + (r ? 1 : 0);
};

/**
 * Martello and Toth's L2 bound. `w` is sorted from largest to smallest. Items above half a
 * bin each need their own; for every threshold α, items in [α, c/2] must fill what is left
 * beside the items in (c/2, c − α].
 */
export function lowerBound(w: number[], c: number, most: number): number {
  const n = w.length;
  let total = 0;
  for (const x of w) total += x;
  let best = Math.max(up(total, c), up(n, most));
  let big = 0;
  while (big < n && 2 * w[big] > c) big++;
  best = Math.max(best, big);
  // Sweep α downward over the distinct small sizes.
  let small = 0;
  let mid = 0;
  let midSum = 0;
  let j = big - 1;
  for (let i = big; i < n; ) {
    const a = w[i];
    while (i < n && w[i] === a) small += w[i++];
    while (j >= 0 && w[j] <= c - a) {
      mid++;
      midSum += w[j--];
    }
    const extra = up(Math.max(0, small - (mid * c - midSum)), c);
    best = Math.max(best, big + extra);
  }
  // No bin holds more items than the smallest ones that fit together.
  let fit = 0;
  let load = 0;
  for (let i = n - 1; i >= 0 && fit < most && load + w[i] <= c; i--) {
    load += w[i];
    fit++;
  }
  return Math.max(best, up(n, Math.max(1, fit)));
}

function greedy(w: number[], c: number, most: number, tight: boolean) {
  const bins: number[][] = [];
  const left: number[] = [];
  w.forEach((x, i) => {
    let at = -1;
    for (let b = 0; b < bins.length; b++) {
      if (left[b] < x || bins[b].length >= most) continue;
      if (at < 0 || left[b] < left[at]) at = b;
      if (!tight) break;
    }
    if (at < 0) {
      at = bins.length;
      bins.push([]);
      left.push(c);
    }
    bins[at].push(i);
    left[at] -= x;
  });
  return bins;
}

/**
 * Minimum bin slack: fills one bin at a time around the largest item left, looking for the
 * combination that leaves the least room.
 */
function slackFill(w: number[], c: number, most: number) {
  const n = w.length;
  const used = new Uint8Array(n);
  const bins: number[][] = [];
  const each = 400;
  for (let first = 0; first < n; first++) {
    if (used[first]) continue;
    used[first] = 1;
    const rest: number[] = [];
    for (let i = first + 1; i < n; i++) if (!used[i] && w[i] <= c - w[first]) rest.push(i);
    const after = new Array<number>(rest.length + 1).fill(0);
    for (let i = rest.length - 1; i >= 0; i--) after[i] = after[i + 1] + w[rest[i]];
    let best = c - w[first];
    let pick: number[] = [];
    const now: number[] = [];
    let steps = each;
    const fill = (i: number, room: number) => {
      if (room < best) {
        best = room;
        pick = now.slice();
      }
      if (now.length + 1 >= most) return;
      for (let j = i; j < rest.length && best > 0 && steps > 0; j++) {
        steps--;
        if (room - after[j] >= best) return;
        const x = w[rest[j]];
        if (x > room || (j > i && x === w[rest[j - 1]])) continue;
        now.push(rest[j]);
        fill(j + 1, room - x);
        now.pop();
      }
    };
    fill(0, best);
    for (const i of pick) used[i] = 1;
    bins.push([first, ...pick]);
  }
  return bins;
}

/**
 * Tries to fit everything into `limit` bins, largest first. Returns the bins, null when no
 * such packing exists, or undefined when the work runs out.
 */
function fitInto(w: number[], c: number, most: number, limit: number, meter: { left: number }) {
  const n = w.length;
  let total = 0;
  for (const x of w) total += x;
  const room = new Array<number>(limit).fill(c);
  const count = new Array<number>(limit).fill(0);
  const where = new Array<number>(n).fill(-1);
  let open = 0;
  let waste = limit * c - total;
  let slots = limit * most - n;
  const least = w[n - 1];
  let out = false;

  const place = (i: number): boolean => {
    if (i === n) return true;
    const x = w[i];
    for (let b = 0; b <= open && b < limit; b++) {
      meter.left -= 2;
      if (meter.left < 0) {
        out = true;
        return false;
      }
      if (room[b] < x || count[b] >= most) continue;
      let twin = false;
      for (let a = 0; a < b; a++) {
        meter.left--;
        if (room[a] === room[b] && count[a] === count[b]) {
          twin = true;
          break;
        }
      }
      if (twin) continue;
      const fresh = b === open;
      if (fresh) open++;
      room[b] -= x;
      count[b]++;
      where[i] = b;
      const full = count[b] === most;
      const lost = full || room[b] < least ? room[b] : 0;
      const idle = !full && room[b] < least ? most - count[b] : 0;
      waste -= lost;
      slots -= idle;
      if (waste >= 0 && slots >= 0 && place(i + 1)) return true;
      waste += lost;
      slots += idle;
      room[b] += x;
      count[b]--;
      if (fresh) open--;
      if (out) return false;
      // Trying other bins is pointless for an item that fills one, or after an empty bin.
      if (fresh || x === c || (room[b] === x && most >= n)) return false;
    }
    return false;
  };
  if (waste < 0 || slots < 0) return null;
  if (place(0)) {
    const bins: number[][] = Array.from({ length: open }, () => []);
    where.forEach((b, i) => {
      bins[b].push(i);
    });
    return bins;
  }
  return out ? undefined : null;
}

/** Packs sizes `w`, sorted from largest to smallest, into as few bins as it can find. */
export function pack(w: number[], c: number, most: number): Packing {
  let bins = greedy(w, c, most, false);
  const other = greedy(w, c, most, true);
  if (other.length < bins.length) bins = other;
  let bound = lowerBound(w, c, most);
  if (bound < bins.length) {
    const tight = slackFill(w, c, most);
    if (tight.length < bins.length) bins = tight;
  }
  const meter = { left: WORK };
  while (bound < bins.length) {
    const got = fitInto(w, c, most, bins.length - 1, meter);
    if (got === undefined) break;
    if (got === null) {
      bound = bins.length;
      break;
    }
    bins = got;
  }
  return { bins, bound, optimal: bound === bins.length };
}
