import { gcd } from 'formulast';
import { MEET_LIMIT, meet, packable, sample } from './meet';

export const STEP_LIMIT = 8000;
/** Used instead when the amounts are too large for the meet-in-the-middle pass. */
export const LONG_LIMIT = 40000;
export const FALLBACK = 10000;

export interface Found {
  items: number[];
  total: number;
}
export interface Search {
  found: Found[];
  exhaustive: boolean;
  stopped: 'exhaustive' | 'enough' | 'limit';
  optimal: boolean;
  /** Every combination of at most this many items was examined. */
  cleared: number;
  steps: number;
}

/**
 * Looks for subsets of `v` (whole cents) summing to within `tol` of `target`, smallest
 * subsets first. Within one size, closer totals win, then earlier items.
 */
export function search(
  v: number[],
  target: number,
  tol: number,
  want: number,
  limit = STEP_LIMIT,
  meetLimit = MEET_LIMIT,
): Search {
  if (meetLimit > 0 && !packable(v)) {
    meetLimit = 0;
    if (limit === STEP_LIMIT) limit = LONG_LIMIT;
  }
  const n = v.length;
  const lo = target - tol;
  const hi = target + tol;

  // least[i][r] and most[i][r]: extremes of r items chosen from v[i..].
  const least: number[][] = new Array(n + 1);
  const most: number[][] = new Array(n + 1);
  least[n] = [0];
  most[n] = [0];
  const sorted: number[] = [];
  for (let i = n - 1; i >= 0; i--) {
    let p = 0;
    while (p < sorted.length && sorted[p] < v[i]) p++;
    sorted.splice(p, 0, v[i]);
    const m = sorted.length;
    const a = [0];
    const b = [0];
    for (let r = 0; r < m; r++) {
      a.push(a[r] + sorted[r]);
      b.push(b[r] + sorted[m - 1 - r]);
    }
    least[i] = a;
    most[i] = b;
  }

  // With no tolerance, totals move in steps of the common divisor.
  if (tol === 0) {
    let g = 0;
    for (const x of v) g = gcd(g, x);
    if (g > 1 && target % g !== 0)
      return {
        found: [],
        exhaustive: true,
        stopped: 'exhaustive',
        optimal: false,
        cleared: n,
        steps: 0,
      };
  }

  const found: Found[] = [];
  let steps = 0;
  let cleared = 0;
  const pick: number[] = [];

  // After the limit, bounded passes look for any larger combination.
  const fallback = (min: number) => {
    if (meetLimit > 0 && min <= n) {
      const m = sample(v, target, tol, min, meetLimit / 2);
      steps += m.steps;
      if (m.found.length) {
        found.push(m.found[0]);
        return;
      }
    }
    const end = steps + FALLBACK;
    let stop = min > n;
    const up = new Array<number>(n + 1).fill(0);
    const down = new Array<number>(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      up[i] = up[i + 1] + Math.max(0, v[i]);
      down[i] = down[i + 1] + Math.min(0, v[i]);
    }
    const walk = (i: number, sum: number) => {
      if (stop) return;
      if (++steps > end) {
        stop = true;
        return;
      }
      if (pick.length >= min && sum >= lo && sum <= hi) {
        found.push({ items: pick.slice(), total: sum });
        stop = true;
        return;
      }
      if (i === n || pick.length + n - i < min) return;
      if (sum + up[i] < lo || sum + down[i] > hi) return;
      pick.push(i);
      walk(i + 1, sum + v[i]);
      pick.pop();
      walk(i + 1, sum);
    };
    walk(0, 0);
    if (steps > end) steps = end;
  };

  for (let k = 1; k <= n; k++) {
    if (least[0][k] > hi || most[0][k] < lo) {
      cleared = k;
      continue;
    }
    const level: Found[] = [];
    const room = want - found.length;
    let full = false;
    let out = false;
    const keep = (total: number) => {
      const s = { items: pick.slice(), total };
      if (tol === 0) {
        level.push(s);
        if (level.length >= room) full = true;
        return;
      }
      const d = Math.abs(total - target);
      let at = level.length;
      while (at > 0 && Math.abs(level[at - 1].total - target) > d) at--;
      if (at < room) {
        level.splice(at, 0, s);
        if (level.length > room) level.pop();
      }
      if (level.length >= room && level[room - 1].total === target) full = true;
    };
    const walk = (from: number, r: number, sum: number) => {
      if (r === 1) {
        for (let i = from; i < n; i++) {
          if (++steps > limit) {
            out = true;
            return;
          }
          const t = sum + v[i];
          if (t >= lo && t <= hi) {
            pick.push(i);
            keep(t);
            pick.pop();
            if (full) return;
          }
        }
        return;
      }
      for (let i = from; i <= n - r; i++) {
        if (++steps > limit) {
          out = true;
          return;
        }
        if (sum + least[i][r] > hi || sum + most[i][r] < lo) return;
        const t = sum + v[i];
        if (t + least[i + 1][r - 1] > hi || t + most[i + 1][r - 1] < lo) continue;
        pick.push(i);
        walk(i + 1, r - 1, t);
        pick.pop();
        if (full || out) return;
      }
    };
    walk(0, k, 0);
    if (out && meetLimit > 0) {
      const all = v.map((_, i) => i);
      const had = found.length > 0;
      const m = meet(v, all, target, tol, want - found.length, k, meetLimit);
      steps += m.steps;
      if (m.cleared >= k || m.found.length) {
        for (const s of m.found) found.push(s);
        cleared = m.cleared;
        const optimal = had || m.optimal;
        if (m.stopped === 'done')
          return { found, exhaustive: true, stopped: 'exhaustive', optimal, cleared: n, steps };
        if (m.stopped === 'enough')
          return { found, exhaustive: false, stopped: 'enough', optimal, cleared, steps };
        if (!found.length) fallback(cleared + 1);
        return { found, exhaustive: false, stopped: 'limit', optimal, cleared, steps };
      }
    }
    for (const s of level) found.push(s);
    if (out && !found.length) fallback(k + 1);
    if (out)
      return {
        found,
        exhaustive: false,
        stopped: 'limit',
        optimal:
          found.length > 0 &&
          found[0].items.length <= k &&
          (found[0].items.length < k || found[0].total === target),
        cleared,
        steps,
      };
    if (full || found.length >= want)
      return { found, exhaustive: false, stopped: 'enough', optimal: true, cleared, steps };
    cleared = k;
  }
  return {
    found,
    exhaustive: true,
    stopped: 'exhaustive',
    optimal: found.length > 0,
    cleared,
    steps,
  };
}
