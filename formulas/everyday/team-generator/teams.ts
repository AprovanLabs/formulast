import type { Random } from 'formulast/lib/random';

export interface Problem {
  /** People in each block. */
  size: number[];
  /** Summed skill of each block. */
  skill: number[];
  /** Blocks each block must avoid. */
  avoid: number[][];
  teams: number;
  /** Every team holds `base` people, and `extra` teams hold one more. */
  base: number;
  extra: number;
}

/** Team index for each block, or null. `done` is false when the step limit cut in. */
export interface Result {
  at: number[] | null;
  done: boolean;
}

class Board {
  at: Int32Array;
  load: Int32Array;
  sum: Float64Array;
  big = 0;
  constructor(readonly p: Problem) {
    this.at = new Int32Array(p.size.length).fill(-1);
    this.load = new Int32Array(p.teams);
    this.sum = new Float64Array(p.teams);
  }
  fits(b: number, t: number) {
    const { base, extra, size, avoid } = this.p;
    const next = this.load[t] + size[b];
    if (next > base) {
      if (next > base + 1) return false;
      if (this.load[t] <= base && this.big >= extra) return false;
    }
    const av = avoid[b];
    for (let i = 0; i < av.length; i++) if (this.at[av[i]] === t) return false;
    return true;
  }
  put(b: number, t: number) {
    const { base, size, skill } = this.p;
    if (this.load[t] <= base && this.load[t] + size[b] > base) this.big++;
    this.load[t] += size[b];
    this.sum[t] += skill[b];
    this.at[b] = t;
  }
  take(b: number) {
    const { base, size, skill } = this.p;
    const t = this.at[b];
    if (this.load[t] > base && this.load[t] - size[b] <= base) this.big--;
    this.load[t] -= size[b];
    this.sum[t] -= skill[b];
    this.at[b] = -1;
  }
}

/** Any valid split, in random order. */
export function anySplit(p: Problem, rnd: Random, limit: number): Result {
  const m = p.size.length;
  const board = new Board(p);
  const teams = rnd.shuffle(Array.from({ length: p.teams }, (_, i) => i));
  const order = rnd
    .shuffle(Array.from({ length: m }, (_, i) => i))
    .sort((a, b) => p.size[b] - p.size[a] || p.avoid[b].length - p.avoid[a].length);
  const turn = order.map(() => rnd.int(0, p.teams - 1));
  let steps = 0;
  const go = (d: number): boolean => {
    if (d === m) return true;
    const b = order[d];
    let triedEmpty = false;
    for (let i = 0; i < p.teams; i++) {
      steps += 3 + p.avoid[b].length;
      if (steps > limit) return false;
      const t = teams[(i + turn[d]) % p.teams];
      if (board.load[t] === 0) {
        if (triedEmpty) continue;
        triedEmpty = true;
      }
      if (!board.fits(b, t)) continue;
      board.put(b, t);
      if (go(d + 1)) return true;
      board.take(b);
    }
    return false;
  };
  const ok = go(0);
  return { at: ok ? Array.from(board.at) : null, done: ok || steps <= limit };
}

/** Sum over teams of (team average − overall average)². */
export function imbalance(p: Problem, at: ArrayLike<number>) {
  let total = 0;
  let n = 0;
  const s = new Float64Array(p.teams);
  const c = new Float64Array(p.teams);
  for (let b = 0; b < p.size.length; b++) {
    s[at[b]] += p.skill[b];
    c[at[b]] += p.size[b];
    total += p.skill[b];
    n += p.size[b];
  }
  const mu = total / n;
  let cost = 0;
  for (let t = 0; t < p.teams; t++) cost += (s[t] / c[t] - mu) ** 2;
  return cost;
}

export function balancedSplit(p: Problem, rnd: Random, limit: number): Result {
  const m = p.size.length;
  const k = p.teams;
  const n = p.base * k + p.extra;
  const mu = p.skill.reduce((a, b) => a + b, 0) / n;
  const ex = p.skill.map((s, b) => s - mu * p.size[b]);
  let scale = 0;
  for (const e of ex) scale = Math.max(scale, Math.abs(e));
  const eps = 1e-12 * Math.max(1e-300, scale * scale);
  const q: Problem = { ...p, skill: ex };
  const part = (e: number, c: number) => (e / c) ** 2;

  // Start from a snake draft over a lightly shuffled order, then improve by swaps.
  const ids = Array.from({ length: m }, (_, i) => i);
  const avg = (b: number) => ex[b] / p.size[b];
  let best: number[] | null = null;
  let bestCost = Infinity;
  let work = 0;
  const heat = limit / 2;

  const board = new Board(q);
  const improve = () => {
    let moved = true;
    while (moved && work < heat) {
      moved = false;
      for (let x = 0; x < m && work < heat; x++) {
        const a = ids[x];
        for (let y = x + 1; y < m; y++) {
          const b = ids[y];
          work += 2;
          const s = board.at[a];
          const t = board.at[b];
          if (s === t) continue;
          const cs = board.load[s];
          const ct = board.load[t];
          const ds = cs - p.size[a] + p.size[b];
          const dt = ct - p.size[b] + p.size[a];
          const es = board.sum[s] - ex[a] + ex[b];
          const et = board.sum[t] - ex[b] + ex[a];
          const gain =
            part(board.sum[s], cs) + part(board.sum[t], ct) - part(es, ds) - part(et, dt);
          if (gain <= eps) continue;
          work += 10;
          board.take(a);
          board.take(b);
          if (board.fits(a, t)) {
            board.put(a, t);
            if (board.fits(b, s)) {
              board.put(b, s);
              moved = true;
              continue;
            }
            board.take(a);
          }
          board.put(a, s);
          board.put(b, t);
        }
      }
    }
  };

  const constrained = p.size.some((s) => s > 1) || p.avoid.some((a) => a.length);
  for (let round = 0; round < 6 && work < heat; round++) {
    for (let b = 0; b < m; b++) if (board.at[b] >= 0) board.take(b);
    board.sum.fill(0);
    let placed = false;
    if (!constrained || round < 3) {
      const order = rnd.shuffle(ids);
      if (round > 0) {
        const jitter = order.map(() => rnd.next() * scale * 0.3 * round);
        const key = new Map(order.map((b, i) => [b, avg(b) + jitter[i]]));
        order.sort((a, b) => key.get(b)! - key.get(a)!);
      } else order.sort((a, b) => avg(b) - avg(a));
      if (constrained && round > 0) order.sort((a, b) => p.size[b] - p.size[a]);
      placed = true;
      for (const b of order) {
        let pick = -1;
        let low = Infinity;
        for (let t = 0; t < k; t++) {
          work += 2;
          if (!board.fits(b, t)) continue;
          // Fill evenly: prefer the emptiest team, then the weakest so far.
          const v = board.load[t] * (scale * 2 * n + 1) + board.sum[t];
          if (v < low) {
            low = v;
            pick = t;
          }
        }
        if (pick < 0) {
          placed = false;
          break;
        }
        board.put(b, pick);
      }
    }
    if (!placed) {
      for (let b = 0; b < m; b++) if (board.at[b] >= 0) board.take(b);
      board.sum.fill(0);
      const r = anySplit(q, rnd, Math.max(1000, heat / 6));
      work += heat / 12;
      if (!r.at) {
        if (r.done) return r;
        continue;
      }
      r.at.forEach((t, b) => {
        board.put(b, t);
      });
    }
    improve();
    const c = imbalance(p, board.at);
    if (c < bestCost - eps || !best) {
      bestCost = c;
      best = Array.from(board.at);
    }
    if (bestCost <= eps) return { at: best, done: true };
  }

  // Exhaustive branch and bound over the rest of the budget.
  const order = ids
    .slice()
    .sort((a, b) => p.size[b] - p.size[a] || Math.abs(ex[b]) - Math.abs(ex[a]));
  // Range of excess per person among the blocks still to place.
  const lo = new Float64Array(m + 1).fill(Infinity);
  const hi = new Float64Array(m + 1).fill(-Infinity);
  for (let d = m - 1; d >= 0; d--) {
    lo[d] = Math.min(lo[d + 1], avg(order[d]));
    hi[d] = Math.max(hi[d + 1], avg(order[d]));
  }
  const tree = new Board(q);
  let steps = 0;
  const cap = limit / 2;
  let cut = false;
  const bound = (d: number) => {
    let total = 0;
    for (let t = 0; t < k; t++) {
      const c = tree.load[t];
      const e = tree.sum[t];
      const rMin = Math.max(0, p.base - c);
      const rMax = c > p.base ? 0 : p.base + (tree.big < p.extra ? 1 : 0) - c;
      if (rMax === 0) {
        total += part(e, c);
        continue;
      }
      const l = lo[d];
      const h = hi[d];
      const low = e + Math.min(l * rMin, l * rMax);
      const high = e + Math.max(h * rMin, h * rMax);
      const near = low > 0 ? low : high < 0 ? -high : 0;
      if (near > 0) total += part(near, c + rMax);
    }
    return total;
  };
  const go = (d: number) => {
    if (d === m) {
      let c = 0;
      for (let t = 0; t < k; t++) c += part(tree.sum[t], tree.load[t]);
      if (c < bestCost - eps || !best) {
        bestCost = c;
        best = Array.from(tree.at);
      }
      return;
    }
    if (best && (bestCost <= eps || bound(d) >= bestCost - eps)) return;
    const b = order[d];
    let triedEmpty = false;
    for (let t = 0; t < k; t++) {
      steps += 4 + k;
      if (steps > cap) {
        cut = true;
        return;
      }
      if (tree.load[t] === 0) {
        if (triedEmpty) continue;
        triedEmpty = true;
      }
      if (!tree.fits(b, t)) continue;
      tree.put(b, t);
      go(d + 1);
      tree.take(b);
      if (cut) return;
    }
  };
  go(0);
  return { at: best, done: !cut };
}

/** A uniformly random split that obeys the rules, by rejection, or null if none turned up. */
export function uniformSplit(p: Problem, rnd: Random, limit: number): number[] | null {
  const m = p.size.length;
  const slots: number[] = [];
  for (let t = 0; t < p.teams; t++)
    for (let i = 0; i < p.base + (t < p.extra ? 1 : 0); i++) slots.push(t);
  const at = new Array<number>(m).fill(0);
  const who: number[] = [];
  for (let b = 0; b < m; b++) for (let i = 0; i < p.size[b]; i++) who.push(b);
  const n = who.length;
  for (let left = limit; left > 0; left -= 2 * n) {
    at.fill(-1);
    let ok = true;
    for (let i = 0; i < n; i++) {
      const j = i + Math.floor(rnd.next() * (n - i));
      const b = who[j];
      who[j] = who[i];
      who[i] = b;
      const t = slots[i];
      if (at[b] >= 0 && at[b] !== t) {
        ok = false;
        break;
      }
      at[b] = t;
    }
    if (ok)
      for (let b = 0; b < m && ok; b++)
        for (const o of p.avoid[b])
          if (at[o] === at[b]) {
            ok = false;
            break;
          }
    if (ok) return at;
  }
  return null;
}
