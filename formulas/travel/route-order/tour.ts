import { seeded } from 'formulast';

/** Most stops between the two ends that the exact method takes on. */
export const EXACT = 11;
/** Inner steps for the improving search and for the bound. */
const SEARCH = 75_000;
const ASCENT = 100_000;

/**
 * A route through nodes 0..n-1 of the flat cost matrix `d`. It leaves node 0, visits nodes
 * 1..n-1 once each, and finishes with cost `tail[last]`.
 */
export interface Problem {
  n: number;
  d: Float64Array;
  tail: Float64Array;
  /** Whether the tail returns to node 0. */
  round?: boolean;
}

export interface Tour {
  order: number[];
  cost: number;
  bound: number;
  optimal: boolean;
}

export function costOf({ n, d, tail }: Problem, order: ArrayLike<number>) {
  let c = 0;
  for (let i = 0; i + 1 < n; i++) c += d[order[i] * n + order[i + 1]];
  return c + tail[order[n - 1]];
}

/** Held–Karp dynamic programming over subsets. */
function heldKarp(p: Problem): Tour {
  const { n, d, tail } = p;
  const m = n - 1;
  const full = (1 << m) - 1;
  const best = new Float64Array((full + 1) * m).fill(Infinity);
  const prev = new Int8Array((full + 1) * m).fill(-1);
  for (let j = 0; j < m; j++) best[(1 << j) * m + j] = d[j + 1];
  for (let s = 1; s <= full; s++) {
    const base = s * m;
    for (let j = 0; j < m; j++) {
      const here = best[base + j];
      if (here === Infinity) continue;
      const row = (j + 1) * n + 1;
      for (let k = 0; k < m; k++) {
        const bit = 1 << k;
        if (s & bit) continue;
        const at = (s | bit) * m + k;
        const c = here + d[row + k];
        if (c < best[at]) {
          best[at] = c;
          prev[at] = j;
        }
      }
    }
  }
  let end = 0;
  let low = Infinity;
  for (let j = 0; j < m; j++) {
    const c = best[full * m + j] + tail[j + 1];
    if (c < low) {
      low = c;
      end = j;
    }
  }
  const order = new Array<number>(n).fill(0);
  for (let s = full, i = m; i > 0; i--) {
    order[i] = end + 1;
    const back = prev[s * m + end];
    s ^= 1 << end;
    end = back;
  }
  return { order, cost: costOf(p, order), bound: costOf(p, order), optimal: true };
}

function nearest({ n, d }: Problem, r: () => number, noise: number) {
  const order = [0];
  const used = new Uint8Array(n);
  used[0] = 1;
  let at = 0;
  for (let i = 1; i < n; i++) {
    let pick = -1;
    let low = Infinity;
    for (let j = 1; j < n; j++) {
      if (used[j]) continue;
      const c = noise ? d[at * n + j] * (1 + noise * r()) : d[at * n + j];
      if (c < low || pick < 0) {
        low = c;
        pick = j;
      }
    }
    used[pick] = 1;
    order.push(pick);
    at = pick;
  }
  return order;
}

/** 2-opt and relocation of up to three stops, until neither helps or the work runs out. */
function improve(p: Problem, order: number[], meter: { left: number }) {
  const { n, d, tail } = p;
  // Extended matrix in which node n stands for the finish.
  const N = n + 1;
  const c = new Float64Array(N * N);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) c[i * N + j] = d[i * n + j];
    c[i * N + n] = tail[i];
  }
  const t = [...order, n];
  const eps = 1e-10 * costOf(p, order) + 1e-300;
  let changed = true;
  while (changed && meter.left > 0) {
    changed = false;
    for (let i = 1; i < n - 1 && meter.left > 0; i++) {
      const a = t[i - 1] * N;
      const fi = t[i];
      let inner = c[a + fi];
      for (let j = i + 1; j < n; j++) {
        const u = t[j - 1];
        const v = t[j];
        inner += c[u * N + v] - c[v * N + u];
        const z = t[j + 1];
        meter.left--;
        if (inner + c[v * N + z] - c[a + v] - c[fi * N + z] > eps) {
          for (let x = i, y = j; x < y; x++, y--) {
            const s = t[x];
            t[x] = t[y];
            t[y] = s;
          }
          changed = true;
          break;
        }
      }
    }
    for (let len = 1; len <= 3; len++) {
      for (let i = 1; i + len <= n && meter.left > 0; i++) {
        const a = t[i - 1] * N;
        const f = t[i];
        const l = t[i + len - 1] * N;
        const z = t[i + len];
        const saved = c[a + f] + c[l + z] - c[a + z] - eps;
        if (saved <= 0) continue;
        for (let k = 0; k < n; k++) {
          meter.left--;
          if (k >= i - 1 && k < i + len) continue;
          const x = t[k] * N;
          const y = t[k + 1];
          if (c[x + f] + c[l + y] - c[x + y] < saved) {
            const seg = t.splice(i, len);
            t.splice(k < i ? k + 1 : k + 1 - len, 0, ...seg);
            changed = true;
            break;
          }
        }
      }
    }
  }
  return t.slice(0, n);
}

/** Assignment relaxation: every node gets one way out and one way in. */
function assignmentBound({ n, d, tail }: Problem) {
  // Row i leaves node i; column j enters node j + 1, and column n - 1 is the finish.
  const cost = (i: number, j: number) =>
    j === n - 1 ? (i === 0 ? Infinity : tail[i]) : j + 1 === i ? Infinity : d[i * n + j + 1];
  const u = new Float64Array(n + 1);
  const v = new Float64Array(n + 1);
  const owner = new Int32Array(n + 1);
  const way = new Int32Array(n + 1);
  const low = new Float64Array(n + 1);
  const seen = new Uint8Array(n + 1);
  for (let i = 1; i <= n; i++) {
    owner[0] = i;
    let j0 = 0;
    low.fill(Infinity);
    seen.fill(0);
    do {
      seen[j0] = 1;
      const i0 = owner[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (seen[j]) continue;
        const cur = cost(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < low[j]) {
          low[j] = cur;
          way[j] = j0;
        }
        if (low[j] < delta) {
          delta = low[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (seen[j]) {
          u[owner[j]] += delta;
          v[j] -= delta;
        } else low[j] -= delta;
      }
      j0 = j1;
    } while (owner[j0] !== 0);
    do {
      const j1 = way[j0];
      owner[j0] = owner[j1];
      j0 = j1;
    } while (j0);
  }
  let sum = 0;
  for (let j = 1; j <= n; j++) sum += cost(owner[j] - 1, j - 1);
  return sum;
}

/**
 * Held–Karp 1-tree bound with subgradient ascent. A one-way route becomes a cycle through an
 * extra node joined to the start at no cost and to every other node at its finishing cost.
 */
function treeBound({ n, d, tail, round }: Problem, upper: number, share = 1) {
  // The special node is last; the tree spans the others.
  const N = round ? n : n + 1;
  const w = new Float64Array(N * N);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) w[i * N + j] = Math.min(d[i * n + j], d[j * n + i]);
  if (!round) for (let i = 1; i < n; i++) w[i * N + n] = w[n * N + i] = tail[i];
  const M = N - 1;
  const pi = new Float64Array(N);
  const deg = new Int32Array(N);
  const dir = new Float64Array(N);
  const near = new Float64Array(N);
  const from = new Int32Array(N);
  const done = new Uint8Array(N);
  const rounds = Math.max(15, Math.min(200, Math.floor((share * ASCENT) / (N * N))));
  let best = -Infinity;
  let step = 0;
  for (let it = 0; it < rounds; it++) {
    deg.fill(0);
    done.fill(0);
    let total = 0;
    done[0] = 1;
    for (let j = 1; j < M; j++) {
      near[j] = w[j] + pi[0] + pi[j];
      from[j] = 0;
    }
    for (let s = 1; s < M; s++) {
      let k = -1;
      let low = Infinity;
      for (let j = 1; j < M; j++)
        if (!done[j] && near[j] < low) {
          low = near[j];
          k = j;
        }
      done[k] = 1;
      total += low;
      deg[k]++;
      deg[from[k]]++;
      const pk = pi[k];
      const row = k * N;
      for (let j = 1; j < M; j++) {
        const e = w[row + j] + pk + pi[j];
        if (e < near[j] && !done[j]) {
          near[j] = e;
          from[j] = k;
        }
      }
    }
    let a = 0;
    let b = 0;
    let ca = Infinity;
    let cb = Infinity;
    for (let j = 0; j < M; j++) {
      const e = w[M * N + j] + pi[j];
      if (e < ca) {
        b = a;
        cb = ca;
        a = j;
        ca = e;
      } else if (e < cb) {
        b = j;
        cb = e;
      }
    }
    total += ca + cb;
    deg[a]++;
    deg[b]++;
    let norm = 0;
    for (let j = 0; j < M; j++) {
      total -= 2 * pi[j];
      norm += (deg[j] - 2) ** 2;
    }
    if (total > best) best = total;
    if (!norm || upper - total <= 1e-9 * upper) break;
    if (it === 0) step = (0.5 * Math.max(upper - total, 0.01 * upper)) / norm;
    for (let j = 0; j < M; j++) {
      dir[j] = 0.7 * (deg[j] - 2) + 0.3 * dir[j];
      pi[j] += step * dir[j];
    }
    step *= 1 - 3 / rounds;
  }
  return best;
}

export function solveTour(p: Problem, exact = EXACT): Tour {
  const { n, d } = p;
  if (n <= 2) {
    const order = n === 1 ? [0] : [0, 1];
    const cost = costOf(p, order);
    return { order, cost, bound: cost, optimal: true };
  }
  if (n - 1 <= exact) return heldKarp(p);

  const r = seeded(2027);
  const meter = { left: SEARCH };
  let order = improve(p, nearest(p, r, 0), meter);
  let cost = costOf(p, order);
  for (let tries = 0; meter.left > 0 && tries < 30; tries++) {
    meter.left -= n * n;
    let start: number[];
    if (tries % 2) start = nearest(p, r, 0.5);
    else {
      // Double-bridge kick: swap two neighboring stretches.
      start = order.slice();
      const cut = [0, 1, 2].map(() => 1 + Math.floor(r() * (n - 1))).sort((x, y) => x - y);
      const [x, y, z] = cut;
      start = [...order.slice(0, x), ...order.slice(y, z), ...order.slice(x, y), ...order.slice(z)];
    }
    const next = improve(p, start, meter);
    const c = costOf(p, next);
    if (c < cost) {
      cost = c;
      order = next;
    }
  }

  let symmetric = true;
  for (let i = 0; i < n && symmetric; i++)
    for (let j = i + 1; j < n; j++)
      if (d[i * n + j] !== d[j * n + i]) {
        symmetric = false;
        break;
      }
  const bound0 = symmetric
    ? treeBound(p, cost)
    : Math.max(assignmentBound(p), treeBound(p, cost, 0.3));
  const bound = Math.min(cost, Math.max(0, bound0));
  const optimal = cost - bound <= 1e-9 * cost;
  return { order, cost, bound: optimal ? cost : bound, optimal };
}
