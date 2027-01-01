// Chooses which tasks to finish on time and lays them out on an axis of free working time.

export interface Job {
  len: number;
  /** Deadline on the working axis. */
  due: number;
  /** 2 high, 1 medium, 0 low. */
  rank: number;
}

/** Strict tiers: one high task outweighs any number of medium ones, given at most 63 tasks. */
export const worth = (j: Job) => [1, 64, 4096][j.rank];

/** Most states the exact search may create. */
const STEPS = 50000;

const byDue = (jobs: Job[]) =>
  jobs
    .map((_, i) => i)
    .sort((a, b) => jobs[a].due - jobs[b].due || jobs[b].rank - jobs[a].rank || a - b);

/** Moore–Hodgson within each tier, keeping what higher tiers chose. */
function greedy(jobs: Job[], order: number[]) {
  const chosen = new Set<number>();
  for (let r = 2; r >= 0; r--) {
    let t = 0;
    const mine: number[] = [];
    for (const i of order) {
      if (!chosen.has(i) && jobs[i].rank !== r) continue;
      t += jobs[i].len;
      if (jobs[i].rank === r) {
        chosen.add(i);
        mine.push(i);
      }
      if (t > jobs[i].due) {
        let k = 0;
        for (let m = 1; m < mine.length; m++) if (jobs[mine[m]].len > jobs[mine[k]].len) k = m;
        t -= jobs[mine[k]].len;
        chosen.delete(mine[k]);
        mine.splice(k, 1);
      }
    }
  }
  return chosen;
}

/** The most valuable set of tasks that can all finish on time when tasks may be split. */
export function chooseSet(jobs: Job[], cap: number) {
  const order = byDue(jobs).filter((i) => jobs[i].len <= Math.min(jobs[i].due, cap));
  const due = (i: number) => Math.min(jobs[i].due, cap);
  let t = 0;
  const fits = order.every((i) => {
    t += jobs[i].len;
    return t <= due(i);
  });
  if (fits) return { chosen: new Set(order), optimal: true };

  // Pareto front of (time used, value), with a trail back to the tasks taken.
  const trailJob: number[] = [-1];
  const trailUp: number[] = [-1];
  let time = [0];
  let value = [0];
  let trail = [0];
  for (const i of order) {
    const { len } = jobs[i];
    const w = worth(jobs[i]);
    const limit = due(i);
    const nt: number[] = [];
    const nv: number[] = [];
    const nr: number[] = [];
    let a = 0;
    let b = 0;
    let top = -1;
    const m = time.length;
    for (;;) {
      const hasB = b < m && time[b] + len <= limit;
      if (a >= m && !hasB) break;
      if (!hasB || (a < m && time[a] <= time[b] + len)) {
        if (value[a] > top) {
          top = value[a];
          nt.push(time[a]);
          nv.push(top);
          nr.push(trail[a]);
        }
        a++;
      } else {
        const v = value[b] + w;
        if (v > top) {
          top = v;
          if (nt.length && nt[nt.length - 1] === time[b] + len) {
            nt.pop();
            nv.pop();
            nr.pop();
          }
          nt.push(time[b] + len);
          nv.push(v);
          nr.push(trailJob.length);
          trailJob.push(i);
          trailUp.push(trail[b]);
        }
        b++;
      }
    }
    [time, value, trail] = [nt, nv, nr];
    if (trailJob.length > STEPS) {
      const clipped = jobs.map((j) => ({ ...j, due: Math.min(j.due, cap) }));
      return { chosen: greedy(clipped, order), optimal: false };
    }
  }
  const chosen = new Set<number>();
  for (let k = trail[trail.length - 1]; k > 0; k = trailUp[k]) chosen.add(trailJob[k]);
  return { chosen, optimal: true };
}

/** Orders a feasible set so that important work comes as early as the deadlines allow. */
export function sequence(jobs: Job[], chosen: Set<number>, cap: number) {
  const left = byDue(jobs).filter((i) => chosen.has(i));
  const out: number[] = [];
  let t = 0;
  while (left.length) {
    const ends: number[] = [];
    let e = t;
    for (const i of left) {
      e += jobs[i].len;
      ends.push(e);
    }
    // How far every task ahead of k can be pushed back.
    let pick = 0;
    let ahead = Infinity;
    for (let k = 1; k < left.length; k++) {
      ahead = Math.min(ahead, Math.min(jobs[left[k - 1]].due, cap) - ends[k - 1]);
      const j = jobs[left[k]];
      if (j.rank > jobs[left[pick]].rank && ahead >= j.len) pick = k;
    }
    const [i] = left.splice(pick, 1);
    out.push(i);
    t += jobs[i].len;
  }
  return out;
}

/** Greedy placement of whole tasks into free windows, trying several orders. */
export function placeWhole(jobs: Job[], wins: { start: number; end: number }[], late: boolean) {
  const idx = jobs.map((_, i) => i);
  const orders = [
    idx.slice().sort((a, b) => jobs[b].rank - jobs[a].rank || jobs[a].due - jobs[b].due || a - b),
    idx.slice().sort((a, b) => jobs[b].rank - jobs[a].rank || jobs[a].len - jobs[b].len || a - b),
    byDue(jobs),
  ];
  const run = (order: number[]) => {
    // Free gaps in clock seconds.
    const gaps = wins.map((w) => ({ start: w.start, end: w.end }));
    const placed = new Map<number, number>();
    let score = 0;
    const put = (i: number, limit: number) => {
      for (const g of gaps) {
        if (g.start + jobs[i].len > limit) return false;
        if (g.end - g.start >= jobs[i].len) {
          placed.set(i, g.start);
          g.start += jobs[i].len;
          return true;
        }
      }
      return false;
    };
    for (const i of order) if (put(i, jobs[i].due)) score += worth(jobs[i]);
    return { placed, score, put };
  };
  let best = run(orders[0]);
  for (const o of orders.slice(1)) {
    const r = run(o);
    if (r.score > best.score) best = r;
  }
  if (late)
    for (const i of idx
      .filter((i) => !best.placed.has(i))
      .sort((a, b) => jobs[b].rank - jobs[a].rank || jobs[a].due - jobs[b].due || a - b))
      best.put(i, Infinity);
  const all = jobs.reduce((s, j) => s + worth(j), 0);
  return { placed: best.placed, optimal: best.score === all };
}
