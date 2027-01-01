// Finite Markov chains. Solvers avoid subtraction (Grassmann, Taksar, and Heyman) so that
// rare transitions keep their precision.
import { gcd } from 'formulast';

export type Matrix = number[][];

const copy = (a: Matrix): Matrix => a.map((r) => r.slice());

/** Strongly connected components, by an iterative Tarjan search. Returns a class per state. */
export function components(p: Matrix): number[][] {
  const n = p.length;
  const index = new Array<number>(n).fill(-1);
  const low = new Array<number>(n).fill(0);
  const on = new Array<boolean>(n).fill(false);
  const stack: number[] = [];
  const out: number[][] = [];
  let next = 0;
  for (let root = 0; root < n; root++) {
    if (index[root] >= 0) continue;
    const work: [number, number][] = [[root, 0]];
    index[root] = low[root] = next++;
    stack.push(root);
    on[root] = true;
    while (work.length) {
      const top = work[work.length - 1];
      const v = top[0];
      let w = top[1];
      while (w < n && !(p[v][w] > 0)) w++;
      if (w < n) {
        top[1] = w + 1;
        if (index[w] < 0) {
          index[w] = low[w] = next++;
          stack.push(w);
          on[w] = true;
          work.push([w, 0]);
        } else if (on[w]) low[v] = Math.min(low[v], index[w]);
        continue;
      }
      work.pop();
      if (work.length) {
        const u = work[work.length - 1][0];
        low[u] = Math.min(low[u], low[v]);
      }
      if (low[v] === index[v]) {
        const c: number[] = [];
        for (;;) {
          const u = stack.pop()!;
          on[u] = false;
          c.push(u);
          if (u === v) break;
        }
        out.push(c.sort((a, b) => a - b));
      }
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** The period of one strongly connected class: the gcd of its cycle lengths. */
export function period(p: Matrix, members: number[]): number {
  const level = new Map<number, number>([[members[0], 0]]);
  const queue = [members[0]];
  let g = 0;
  for (let h = 0; h < queue.length; h++) {
    const v = queue[h];
    const lv = level.get(v)!;
    for (const w of members) {
      if (!(p[v][w] > 0)) continue;
      const lw = level.get(w);
      if (lw === undefined) {
        level.set(w, lv + 1);
        queue.push(w);
      } else g = gcd(g, lv + 1 - lw);
      if (g === 1) return 1;
    }
  }
  return g;
}

/** Stationary distribution of an irreducible chain. */
export function stationary(p: Matrix): number[] {
  const n = p.length;
  const a = copy(p);
  for (let k = n - 1; k > 0; k--) {
    let s = 0;
    for (let j = 0; j < k; j++) s += a[k][j];
    for (let i = 0; i < k; i++) {
      a[i][k] /= s;
      const f = a[i][k];
      if (f === 0) continue;
      for (let j = 0; j < k; j++) a[i][j] += f * a[k][j];
    }
  }
  const x = new Array<number>(n).fill(0);
  x[0] = 1;
  for (let k = 1; k < n; k++) {
    let t = 0;
    for (let i = 0; i < k; i++) t += x[i] * a[i][k];
    x[k] = t;
  }
  let total = 0;
  for (const v of x) total += v;
  return x.map((v) => v / total);
}

/**
 * Solves (I − Q) x = b for each right-hand side b, where every row of Q leaks `out[i]`
 * probability for good. Works on the exit probabilities directly.
 */
export function solveTransient(q: Matrix, out: number[], rhs: number[][]): number[][] {
  const n = q.length;
  const a = copy(q);
  const e = out.slice();
  const b = rhs.map((r) => r.slice());
  const leave = new Array<number>(n).fill(0);
  for (let k = n - 1; k >= 0; k--) {
    let s = e[k];
    for (let j = 0; j < k; j++) s += a[k][j];
    leave[k] = s;
    for (let i = 0; i < k; i++) {
      const f = a[i][k] / s;
      if (f === 0) continue;
      for (let j = 0; j < k; j++) if (j !== i) a[i][j] += f * a[k][j];
      e[i] += f * e[k];
      for (const r of b) r[i] += f * r[k];
    }
  }
  return b.map((r) => {
    const x = new Array<number>(n).fill(0);
    for (let k = 0; k < n; k++) {
      let t = r[k];
      for (let j = 0; j < k; j++) t += a[k][j] * x[j];
      x[k] = t / leave[k];
    }
    return x;
  });
}

/** States from which `target` can be reached, including itself. */
function reachers(p: Matrix, target: number): boolean[] {
  const n = p.length;
  const seen = new Array<boolean>(n).fill(false);
  seen[target] = true;
  const queue = [target];
  for (let h = 0; h < queue.length; h++) {
    const w = queue[h];
    for (let v = 0; v < n; v++)
      if (!seen[v] && p[v][w] > 0) {
        seen[v] = true;
        queue.push(v);
      }
  }
  return seen;
}

export interface Hitting {
  /** Chance of ever reaching the target. */
  chance: number[];
  /** Expected steps to reach it, given that it is reached. Null when it never is. */
  steps: (number | null)[];
  /** Whether reaching it is certain. */
  sure: boolean[];
}

/** Hitting chances and times from every state to `target`, which counts as reached at once. */
export function hitting(p: Matrix, target: number): Hitting {
  const n = p.length;
  const can = reachers(p, target);
  // States that can wander somewhere the target is out of reach.
  const lost = can.map((c) => !c);
  const queue: number[] = [];
  for (let i = 0; i < n; i++) if (lost[i]) queue.push(i);
  for (let h = 0; h < queue.length; h++) {
    const w = queue[h];
    for (let v = 0; v < n; v++)
      if (!lost[v] && v !== target && p[v][w] > 0) {
        lost[v] = true;
        queue.push(v);
      }
  }
  const idx: number[] = [];
  for (let i = 0; i < n; i++) if (can[i] && i !== target) idx.push(i);
  const chance = new Array<number>(n).fill(0);
  const steps: (number | null)[] = new Array(n).fill(null);
  chance[target] = 1;
  steps[target] = 0;
  if (idx.length) {
    const q = idx.map((i) => idx.map((j) => p[i][j]));
    const hit = idx.map((i) => p[i][target]);
    const out = idx.map((i) => {
      let s = p[i][target];
      for (let j = 0; j < n; j++) if (!can[j]) s += p[i][j];
      return s;
    });
    const unsure = idx.some((i) => lost[i]);
    const h = unsure ? solveTransient(q, out, [hit])[0] : idx.map(() => 1);
    idx.forEach((i, k) => {
      chance[i] = lost[i] ? Math.min(1, h[k]) : 1;
    });
    const [g] = solveTransient(q, out, [idx.map((i) => chance[i])]);
    idx.forEach((i, k) => {
      steps[i] = chance[i] > 0 ? g[k] / chance[i] : null;
    });
  }
  return { chance, steps, sure: lost.map((l) => !l) };
}

export interface Chain {
  p: Matrix;
  /** Closed classes, which the chain never leaves. */
  closed: number[][];
  /** The closed class of each state, or -1 for a transient state. */
  home: number[];
  periods: number[];
  /** Stationary share of each state within its closed class; 0 for transient states. */
  within: number[];
  /** absorb[i][c]: chance that a chain at i ends in closed class c. */
  absorb: Matrix;
  /** Expected steps from each state until it enters a closed class. */
  settle: number[];
}

export function analyze(p: Matrix): Chain {
  const n = p.length;
  const closed = components(p).filter((c) => {
    const inside = new Set(c);
    return c.every((i) => p[i].every((v, j) => v === 0 || inside.has(j)));
  });
  const home = new Array<number>(n).fill(-1);
  const within = new Array<number>(n).fill(0);
  const periods = closed.map((c, k) => {
    const pi = stationary(c.map((i) => c.map((j) => p[i][j])));
    c.forEach((i, m) => {
      home[i] = k;
      within[i] = pi[m];
    });
    return period(p, c);
  });
  const absorb: Matrix = p.map((_, i) => closed.map((_, k) => (home[i] === k ? 1 : 0)));
  const settle = new Array<number>(n).fill(0);
  const idx: number[] = [];
  for (let i = 0; i < n; i++) if (home[i] < 0) idx.push(i);
  if (idx.length) {
    const q = idx.map((i) => idx.map((j) => p[i][j]));
    const r = closed.map((c) =>
      idx.map((i) => {
        let s = 0;
        for (const j of c) s += p[i][j];
        return s;
      }),
    );
    const out = idx.map((_, m) => r.reduce((t, row) => t + row[m], 0));
    const sol = solveTransient(q, out, [idx.map(() => 1), ...r]);
    idx.forEach((i, m) => {
      settle[i] = sol[0][m];
      closed.forEach((_, k) => {
        absorb[i][k] = Math.min(1, sol[k + 1][m]);
      });
    });
  }
  return { p, closed, home, periods, within, absorb, settle };
}

/** The distribution after one more step. */
export function advance(p: Matrix, x: number[]): number[] {
  const n = p.length;
  const y = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const v = x[i];
    if (v === 0) continue;
    const row = p[i];
    for (let j = 0; j < n; j++) y[j] += v * row[j];
  }
  return y;
}

export function times(a: Matrix, b: Matrix): Matrix {
  return a.map((row) => advance(b, row));
}

/** The distribution after k steps. */
export function after(p: Matrix, x: number[], k: number): number[] {
  let y = x;
  let m = p;
  while (k > 0) {
    if (k % 2) y = advance(m, y);
    k = Math.floor(k / 2);
    if (k) m = times(m, m);
  }
  return y;
}

/** Distributions at each of `count` consecutive steps from `x`. */
export function walk(p: Matrix, x: number[], count: number): number[][] {
  const out = [x];
  for (let k = 0; k < count; k++) out.push(advance(p, out[k]));
  return out;
}

/** Whether some state's chance turns back and forth, as in a damped or lasting cycle. */
export function swings(path: number[][]): boolean {
  for (let j = 0; j < path[0].length; j++) {
    let dir = 0;
    let turns = 0;
    let mark = path[0][j];
    for (const x of path) {
      const d = x[j] - mark;
      if (dir !== 0 && d * dir > 0) mark = x[j];
      else if (Math.abs(d) >= 1e-3) {
        if (dir !== 0 && ++turns >= 2) return true;
        dir = Math.sign(d);
        mark = x[j];
      }
    }
  }
  return false;
}
