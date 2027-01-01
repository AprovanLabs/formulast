// Assigns people to shifts. Goals in order: fill the most slots, spread any gaps evenly
// across shifts, then spread hours evenly across people. Times are whole minutes.

export interface Problem {
  /** avail[p][s] */
  avail: boolean[][];
  need: number[];
  len: number[];
  cap: number[];
}

export interface Solution {
  on: boolean[][];
  filled: number;
  /** Whether no schedule fills more slots. */
  proven: boolean;
  /** Whether the spread of gaps and hours is proven best too. */
  exact: boolean;
  bound: number;
}

const FAIR = 720720; // divisible by 1..16, near enough beyond

/** Cost of filling the k-th slot (from 0) of a shift needing n. */
const slotCost = (k: number, n: number) => Math.round((FAIR * (2 * k + 1)) / n);

/**
 * Exact assignment when person p may take any `most[p]` of their shifts. Both sides form
 * polymatroids, so filling slots greedily in rising cost order is optimal: each step takes the
 * cheapest open slot and reaches it from the least loaded person along an alternating path.
 */
function flow(P: Problem, most: number[], costly: boolean) {
  const [np, ns] = [P.avail.length, P.need.length];
  const on = P.avail.map((row) => row.map(() => false));
  const able: number[][] = P.need.map((_, s) => {
    const out: number[] = [];
    for (let p = 0; p < np; p++) if (P.avail[p][s] && most[p] > 0) out.push(p);
    return out;
  });
  const crew: number[][] = P.avail.map(() => []);
  const ks = new Int32Array(ns);
  const dead = new Uint8Array(ns);
  const from = new Int32Array(np); // shift through which p was reached
  const by = new Int32Array(ns); // person who would leave s
  const queue = new Int32Array(ns);
  let total = 0;
  for (;;) {
    let root = -1;
    let low = Infinity;
    for (let s = 0; s < ns; s++) {
      if (dead[s] || ks[s] >= P.need[s]) continue;
      const c = costly ? slotCost(ks[s], P.need[s]) : 0;
      if (c < low) {
        low = c;
        root = s;
      }
    }
    if (root < 0) break;
    // Fast path: a direct pick whose load nobody with room beats.
    let least = Infinity;
    for (let p = 0; p < np; p++)
      if (crew[p].length < most[p] && crew[p].length < least) least = crew[p].length;
    if (least === Infinity) break;
    const direct = able[root];
    let quick = -1;
    for (let j = 0; j < direct.length; j++) {
      const p = direct[j];
      if (!on[p][root] && crew[p].length === least && least < most[p]) {
        quick = p;
        break;
      }
    }
    if (quick >= 0) {
      on[quick][root] = true;
      crew[quick].push(root);
      ks[root]++;
      total++;
      continue;
    }
    from.fill(-1);
    by.fill(-1);
    queue[0] = root;
    by[root] = np;
    let pick = -1;
    let tail = 1;
    for (let h = 0; h < tail; h++) {
      const s = queue[h];
      const list = able[s];
      for (let j = 0; j < list.length; j++) {
        const p = list[j];
        if (from[p] >= 0 || on[p][s]) continue;
        from[p] = s;
        const k = crew[p].length;
        if (k < most[p] && (pick < 0 || k < crew[pick].length)) pick = p;
        if (pick >= 0 && (!costly || crew[pick].length === 0)) break;
        const mine = crew[p];
        for (let m = 0; m < k; m++) {
          const t = mine[m];
          if (by[t] < 0) {
            by[t] = p;
            queue[tail++] = t;
          }
        }
      }
      if (pick >= 0 && (!costly || crew[pick].length === 0)) break;
    }
    if (pick < 0) {
      dead[root] = 1;
      continue;
    }
    let p = pick;
    for (;;) {
      const s = from[p];
      on[p][s] = true;
      crew[p].push(s);
      if (s === root) break;
      p = by[s];
      on[p][s] = false;
      crew[p].splice(crew[p].indexOf(s), 1);
    }
    ks[root]++;
    total++;
  }
  return { total, on };
}

/** The most shifts person p could take. */
function mostShifts(P: Problem, p: number): number {
  const ls = P.len.filter((_, s) => P.avail[p][s] && P.need[s] > 0).sort((a, b) => a - b);
  let [k, used] = [0, 0];
  while (k < ls.length && used + ls[k] <= P.cap[p]) used += ls[k++];
  return k;
}

export function solve(P: Problem, steps = 6000): Solution {
  const [np, ns] = [P.avail.length, P.need.length];
  const most = P.avail.map((_, p) => mostShifts(P, p));
  const lens = new Set(P.len.filter((_, s) => P.need[s] > 0));
  if (lens.size <= 1) {
    const r = flow(P, most, true);
    return { on: r.on, filled: r.total, proven: true, exact: true, bound: r.total };
  }
  // No limit binds: every feasible set of shifts fits, so flow is exact for coverage and gaps.
  const free = P.avail.every(
    (row, p) => row.reduce((t, a, s) => t + (a && P.need[s] > 0 ? P.len[s] : 0), 0) <= P.cap[p],
  );
  const relaxed = flow(P, most, free);
  const bound = relaxed.total;

  const on = P.avail.map((row) => row.map(() => false));
  const used = new Array<number>(np).fill(0);
  const got = new Array<number>(ns).fill(0);
  const fits = (p: number, s: number) =>
    P.avail[p][s] && !on[p][s] && used[p] + P.len[s] <= P.cap[p];
  const put = (p: number, s: number) => {
    on[p][s] = true;
    used[p] += P.len[s];
    got[s]++;
  };
  const take = (p: number, s: number) => {
    on[p][s] = false;
    used[p] -= P.len[s];
    got[s]--;
  };
  const load = (p: number, extra = 0) => (used[p] + extra) ** 2 - used[p] ** 2;
  let work = steps;

  if (free)
    for (let p = 0; p < np; p++) for (let s = 0; s < ns; s++) if (relaxed.on[p][s]) put(p, s);

  const people = P.need.map((_, s) => P.avail.map((_, p) => p).filter((p) => P.avail[p][s]));
  const shiftsOf = P.avail.map((row) => P.need.map((_, s) => s).filter((s) => row[s]));

  // Fill one more slot of shift s, moving others along a chain if needed.
  const augment = (s: number, seen: Set<number>, depth: number): boolean => {
    let best = -1;
    for (const p of people[s]) if (fits(p, s) && (best < 0 || used[p] < used[best])) best = p;
    work -= people[s].length + 1;
    if (best >= 0) {
      put(best, s);
      return true;
    }
    if (depth === 0) return false;
    seen.add(s);
    for (const p of people[s]) {
      if (on[p][s] || work <= 0) continue;
      for (const t of shiftsOf[p]) {
        if (!on[p][t] || seen.has(t) || used[p] - P.len[t] + P.len[s] > P.cap[p]) continue;
        take(p, t);
        put(p, s);
        if (augment(t, seen, depth - 1)) return true;
        take(p, s);
        put(p, t);
      }
    }
    return false;
  };

  const fillAll = () => {
    for (;;) {
      const open = P.need
        .map((_, s) => s)
        .filter((s) => got[s] < P.need[s])
        .sort(
          (a, b) =>
            slotCost(got[a], P.need[a]) - slotCost(got[b], P.need[b]) ||
            people[a].length - P.need[a] - (people[b].length - P.need[b]) ||
            P.len[b] - P.len[a] ||
            a - b,
        );
      if (!open.some((s) => augment(s, new Set(), 6))) return;
    }
  };
  fillAll();

  // Moves one person from a better-covered shift to a worse-covered one.
  const evenGaps = () => {
    let moved = true;
    while (moved && work > 0) {
      moved = false;
      for (let s = 0; s < ns; s++) {
        if (got[s] >= P.need[s]) continue;
        for (const p of people[s]) {
          if (on[p][s] || got[s] >= P.need[s]) continue;
          for (const t of shiftsOf[p]) {
            work--;
            if (!on[p][t] || used[p] - P.len[t] + P.len[s] > P.cap[p]) continue;
            if (slotCost(got[s], P.need[s]) < slotCost(got[t] - 1, P.need[t])) {
              take(p, t);
              put(p, s);
              moved = true;
              break;
            }
          }
        }
      }
    }
  };
  // Hands shifts to less loaded people, or swaps two.
  const evenLoad = () => {
    let moved = true;
    for (let round = 0; moved && round < 50 && work > -steps; round++) {
      moved = false;
      for (let s = 0; s < ns; s++)
        for (const p of people[s]) {
          if (!on[p][s]) continue;
          for (const q of people[s]) {
            work--;
            if (on[q][s]) continue;
            const l = P.len[s];
            if (fits(q, s)) {
              if (load(q, l) + load(p, -l) < 0) {
                take(p, s);
                put(q, s);
                moved = true;
                break;
              }
              continue;
            }
            let swapped = false;
            for (const t of shiftsOf[q]) {
              work--;
              const d = l - P.len[t];
              if (!d || !on[q][t] || on[p][t] || !P.avail[p][t]) continue;
              if (used[q] + d > P.cap[q] || used[p] - d > P.cap[p]) continue;
              if (load(q, d) + load(p, -d) < 0) {
                take(p, s);
                take(q, t);
                put(q, s);
                put(p, t);
                moved = swapped = true;
                break;
              }
            }
            if (swapped) break;
          }
        }
    }
  };
  evenGaps();
  fillAll();
  evenLoad();

  let filled = got.reduce((a, b) => a + b, 0);
  if (filled === bound) return { on, filled, proven: true, exact: false, bound };

  // Exhaustive search for more coverage, within a step limit.
  const order = P.need
    .map((_, s) => s)
    .filter((s) => P.need[s] > 0 && people[s].length)
    .sort((a, b) => people[a].length - P.need[a] - (people[b].length - P.need[b]) || a - b);
  const room = new Array<number>(order.length + 1).fill(0);
  for (let k = order.length - 1; k >= 0; k--)
    room[k] = room[k + 1] + Math.min(P.need[order[k]], people[order[k]].length);
  const cur = P.avail.map((row) => row.map(() => false));
  const u2 = new Array<number>(np).fill(0);
  let best = on.map((r) => r.slice());
  let left = steps;
  let done = true;
  const dfs = (k: number, j: number, have: number, total: number) => {
    if (filled === bound || !done) return;
    if (--left < 0) {
      done = false;
      return;
    }
    if (total > filled) {
      filled = total;
      best = cur.map((r) => r.slice());
    }
    if (k === order.length) return;
    const s = order[k];
    const can = Math.min(P.need[s] - have, people[s].length - j);
    if (total + can + room[k + 1] <= filled) return;
    if (can === 0) return dfs(k + 1, 0, 0, total);
    const p = people[s][j];
    if (u2[p] + P.len[s] <= P.cap[p]) {
      u2[p] += P.len[s];
      cur[p][s] = true;
      dfs(k, j + 1, have + 1, total + 1);
      cur[p][s] = false;
      u2[p] -= P.len[s];
    }
    dfs(k, j + 1, have, total);
  };
  const before = filled;
  dfs(0, 0, 0, 0);
  if (filled > before) {
    for (let p = 0; p < np; p++) for (let s = 0; s < ns; s++) if (on[p][s]) take(p, s);
    for (let p = 0; p < np; p++) for (let s = 0; s < ns; s++) if (best[p][s]) put(p, s);
    evenGaps();
    evenLoad();
  }
  const proven = done || filled === bound;
  return { on, filled, proven, exact: false, bound: proven ? filled : bound };
}
