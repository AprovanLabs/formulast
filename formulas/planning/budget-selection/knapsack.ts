// Exact 0/1 knapsack over whole-number costs and values, with an optional item limit.

/** Most partial selections the frontier search keeps before handing over to branch and bound. */
const FRONTIER = 12_000;
/** Most search nodes branch and bound visits. */
const NODES = 3_000;
/** Most inner steps of that search. */
const WORK = 150_000;

export interface Pick {
  chosen: number[];
  value: number;
  cost: number;
  /** No selection is worth more than this. */
  bound: number;
  optimal: boolean;
}

/** Value per unit of cost. Free items come first, or the fractional bound would be too low. */
const ratio = (v: number, c: number) => (c ? v / c : Infinity);

const better = (v: number, c: number, V: number, C: number) => v > V || (v === V && c < C);

/**
 * Dynamic programming over Pareto frontiers: for each number of items, the selections no
 * other beats on both cost and value. Returns null when the frontiers grow too large.
 */
function frontiers(cost: number[], val: number[], cap: number, k: number): Pick | null {
  const n = cost.length;
  const limited = k < n;
  const layers = limited ? k + 1 : 1;
  const sc: number[] = [0];
  const sv: number[] = [0];
  const from: number[] = [-1];
  const took: number[] = [-1];
  const front: number[][] = Array.from({ length: layers }, (_, i) => (i ? [] : [0]));
  let work = 0;

  for (let i = 0; i < n; i++) {
    const c = cost[i];
    const v = val[i];
    for (let l = limited ? Math.min(k, i + 1) : 0; l >= (limited ? 1 : 0); l--) {
      const a = front[l];
      const b = front[limited ? l - 1 : 0];
      const out: number[] = [];
      let x = 0;
      let y = 0;
      let top = -1;
      let at = -1;
      work += a.length + b.length;
      while (x < a.length || y < b.length) {
        const bc = y < b.length ? sc[b[y]] + c : Infinity;
        if (bc > cap) y = b.length;
        if (x < a.length && sc[a[x]] <= bc) {
          const s = a[x++];
          if (sv[s] > top) {
            if (sc[s] === at) out.pop();
            out.push(s);
            top = sv[s];
            at = sc[s];
          }
        } else {
          const p = b[y++];
          const w = sv[p] + v;
          if (w > top) {
            if (bc === at) out.pop();
            out.push(sc.length);
            sc.push(bc);
            sv.push(w);
            from.push(p);
            took.push(i);
            top = w;
            at = bc;
          }
        }
      }
      front[l] = out;
      if (work > FRONTIER * 4 || sc.length > FRONTIER) return null;
    }
    if (limited) {
      // A selection that a smaller one matches or beats can never lead to a better answer.
      let low = front[0];
      for (let l = 1; l <= Math.min(k, i + 1); l++) {
        const f = front[l];
        const kept: number[] = [];
        const union: number[] = [];
        let x = 0;
        let top = -1;
        work += f.length + low.length;
        for (const s of f) {
          while (x < low.length && sc[low[x]] <= sc[s]) {
            const t = low[x++];
            if (sv[t] > top) {
              union.push(t);
              top = sv[t];
            }
          }
          if (sv[s] > top) {
            kept.push(s);
            union.push(s);
            top = sv[s];
          }
        }
        while (x < low.length) {
          const t = low[x++];
          if (sv[t] > top) {
            union.push(t);
            top = sv[t];
          }
        }
        front[l] = kept;
        low = union;
      }
      if (work > FRONTIER * 4) return null;
    }
  }

  let best = 0;
  for (const f of front) {
    const s = f[f.length - 1];
    if (s !== undefined && better(sv[s], sc[s], sv[best], sc[best])) best = s;
  }
  const chosen: number[] = [];
  for (let s = best; took[s] >= 0; s = from[s]) chosen.push(took[s]);
  return { chosen, value: sv[best], cost: sc[best], bound: sv[best], optimal: true };
}

/** Depth-first branch and bound with a fixed node limit. */
function search(cost: number[], val: number[], cap: number, k: number): Pick {
  const n = cost.length;
  const order = cost
    .map((_, i) => i)
    .sort(
      (a, b) =>
        ratio(val[b], cost[b]) - ratio(val[a], cost[a]) || cost[a] - cost[b] || val[b] - val[a],
    );
  const c = order.map((i) => cost[i]);
  const v = order.map((i) => val[i]);
  const limited = k < n;
  const pc = [0];
  const pv = [0];
  for (let i = 0; i < n; i++) {
    pc.push(pc[i] + c[i]);
    pv.push(pv[i] + v[i]);
  }
  // For each position, the prefix sums of the values from there on, largest first.
  const tops: number[][] = [];
  if (limited) {
    let sorted: number[] = [];
    tops[n] = [0];
    for (let i = n - 1; i >= 0; i--) {
      let at = 0;
      while (at < sorted.length && sorted[at] > v[i]) at++;
      sorted = [...sorted.slice(0, at), v[i], ...sorted.slice(at)];
      const t = [0];
      for (let j = 0; j < Math.min(k, sorted.length); j++) t.push(t[j] + sorted[j]);
      tops[i] = t;
    }
  }
  const slack = 1e-12 * pv[n];
  // With a limit, the price per item that gives the tightest Lagrangian relaxation.
  let price = 0;
  let mixed: number[] = [];
  const tries: number[][] = [];
  if (limited) {
    const t = tops[0];
    const high = t[k] - t[k - 1];
    let tightest = Infinity;
    for (let step = 1; step <= 12; step++) {
      const p = (high * step) / 12;
      const by = c
        .map((_, i) => i)
        .filter((i) => v[i] > p)
        .sort((a, b) => ratio(v[b] - p, c[b]) - ratio(v[a] - p, c[a]) || v[b] - v[a]);
      let sum = p * k;
      let rest = cap;
      for (const j of by) {
        if (c[j] > rest) {
          sum += ((v[j] - p) * rest) / c[j];
          break;
        }
        rest -= c[j];
        sum += v[j] - p;
      }
      tries.push(by);
      if (sum < tightest) {
        tightest = sum;
        price = p;
        mixed = by;
      }
    }
  }
  let work = 0;

  /** Dantzig's bound: fill what is left fractionally, best ratio first. */
  const bound = (i: number, left: number, room: number) => {
    if (room <= 0 || i >= n) return 0;
    let b: number;
    if (pc[n] - pc[i] <= left) b = pv[n] - pv[i];
    else {
      let lo = i;
      let hi = n;
      const goal = pc[i] + left;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (pc[mid] <= goal) lo = mid;
        else hi = mid;
      }
      b = pv[lo] - pv[i] + (v[lo] * (goal - pc[lo])) / c[lo];
    }
    if (limited) {
      const t = tops[i];
      b = Math.min(b, t[Math.min(room, t.length - 1)]);
      // Lagrangian bound: charge `price` for each item instead of counting them.
      let sum = price * room;
      let rest = left;
      for (const j of mixed) {
        work++;
        if (j < i) continue;
        if (c[j] <= rest) {
          rest -= c[j];
          sum += v[j] - price;
        } else {
          sum += ((v[j] - price) * rest) / c[j];
          break;
        }
      }
      if (sum < b) b = sum;
    }
    return Math.floor(b + slack);
  };

  let best = 0;
  let bestCost = 0;
  let bestSet: number[] = [];
  const greedy = (idx: number[]) => {
    let left = cap;
    let got = 0;
    const set: number[] = [];
    for (const i of idx)
      if (set.length < k && c[i] <= left) {
        left -= c[i];
        got += v[i];
        set.push(i);
      }
    if (better(got, cap - left, best, bestCost)) {
      best = got;
      bestCost = cap - left;
      bestSet = set;
    }
  };
  const idx = c.map((_, i) => i);
  greedy(idx);
  greedy(idx.slice().sort((a, b) => v[b] - v[a]));
  for (const by of tries) greedy(by);
  for (let i = 0; i < Math.min(n, 20); i++) greedy([i, ...idx.filter((j) => j !== i)]);

  // Explicit stack of pending "leave out" branches.
  const stack: number[] = [];
  const set: number[] = [];
  let i = 0;
  let left = cap;
  let got = 0;
  let nodes = 0;
  let open = 0;
  let done = false;
  const pending: number[] = [];
  for (;;) {
    work += 40;
    if (++nodes > NODES || work > WORK) {
      open = got + bound(i, left, k - set.length);
      for (const p of pending) if (p > open) open = p;
      break;
    }
    const room = k - set.length;
    const b = got + bound(i, left, room);
    if (b > best && room > 0) {
      // Skip items that no longer fit.
      while (i < n && c[i] > left) i++;
      if (i < n) {
        stack.push(i, left, got);
        pending.push(got + bound(i + 1, left, room));
        set.push(i);
        left -= c[i];
        got += v[i];
        i++;
        continue;
      }
    }
    if (better(got, cap - left, best, bestCost)) {
      best = got;
      bestCost = cap - left;
      bestSet = set.slice();
    }
    let moved = false;
    while (stack.length) {
      got = stack.pop()!;
      left = stack.pop()!;
      i = stack.pop()! + 1;
      set.pop();
      if (pending.pop()! > best) {
        moved = true;
        break;
      }
    }
    if (!moved) {
      done = true;
      break;
    }
  }
  return {
    chosen: bestSet.map((j) => order[j]),
    value: best,
    cost: bestCost,
    bound: done ? best : Math.max(best, open),
    optimal: done || open <= best,
  };
}

/** The most valuable subset of at most `k` items costing at most `cap`. Values must be positive. */
export function knapsack(cost: number[], val: number[], cap: number, k: number): Pick {
  if (!cost.length || k <= 0) return { chosen: [], value: 0, cost: 0, bound: 0, optimal: true };
  return frontiers(cost, val, cap, k) ?? search(cost, val, cap, k);
}

export { search as knapsackSearch };
