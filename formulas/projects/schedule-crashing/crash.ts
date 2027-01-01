import { refuse } from 'formulast';

export interface Task {
  after: number[];
  normal: number;
  crash: number;
  slope: number;
}
export interface Point {
  time: number;
  extra: number;
  durations: number[];
}

const INF = Number.POSITIVE_INFINITY;
const MAX_STEPS = 400;
const MAX_PATHS = 4000;

/**
 * Fulkerson's network flow method for the time–cost curve. Each task has a start and an end
 * event. Shortening it carries flow equal to its cost slope, and once fully shortened it is rigid.
 * Returns the breakpoints of the curve from the normal duration down to the shortest.
 */
export function curve(tasks: Task[], order: number[]): Point[] {
  const n = tasks.length;
  const S = 2 * n;
  const T = S + 1;
  const from: number[] = [];
  const to: number[] = [];
  const len: number[] = [];
  const cap: number[] = [];
  const flow: number[] = [];
  const adj: number[][] = Array.from({ length: T + 1 }, () => []);
  const arc = (u: number, v: number, l: number, c: number) => {
    adj[u].push(from.length);
    adj[v].push(from.length);
    from.push(u);
    to.push(v);
    len.push(l);
    cap.push(c);
    flow.push(0);
  };
  tasks.forEach((t, i) => {
    if (t.crash < t.normal) arc(2 * i, 2 * i + 1, t.normal, t.slope);
    arc(2 * i, 2 * i + 1, t.crash, INF);
    if (!t.after.length) arc(S, 2 * i, 0, INF);
    for (const p of t.after) arc(2 * p + 1, 2 * i, 0, INF);
    arc(2 * i + 1, T, 0, INF);
  });
  const time = new Array<number>(T + 1).fill(0);
  for (const i of order) {
    for (const p of tasks[i].after) time[2 * i] = Math.max(time[2 * i], time[2 * p + 1]);
    time[2 * i + 1] = time[2 * i] + tasks[i].normal;
    time[T] = Math.max(time[T], time[2 * i + 1]);
  }
  const eps = 1e-9 * Math.max(1, time[T]);
  const flowEps = 1e-9 * Math.max(1, ...tasks.map((t) => t.slope));
  const gap = (a: number) => time[to[a]] - time[from[a]] - len[a];
  const tight = (a: number) => Math.abs(gap(a)) <= eps;

  const point = (): Point => {
    let extra = 0;
    const durations = tasks.map((t, i) => {
      const d = Math.min(t.normal, Math.max(t.crash, time[2 * i + 1] - time[2 * i]));
      extra += (t.normal - d) * t.slope;
      return d;
    });
    return { time: time[T], extra, durations };
  };

  const points = [point()];
  let paths = 0;
  for (let step = 0; step < MAX_STEPS; step++) {
    let via: number[];
    let seen: boolean[];
    for (;;) {
      via = new Array<number>(T + 1).fill(-1);
      seen = new Array<boolean>(T + 1).fill(false);
      seen[S] = true;
      const queue = [S];
      for (let q = 0; q < queue.length && !seen[T]; q++) {
        const u = queue[q];
        for (const a of adj[u]) {
          const fwd = from[a] === u;
          const v = fwd ? to[a] : from[a];
          if (seen[v] || !tight(a)) continue;
          if (fwd ? cap[a] - flow[a] > flowEps : flow[a] > flowEps) {
            seen[v] = true;
            via[v] = a;
            queue.push(v);
          }
        }
      }
      if (!seen[T]) break;
      if (++paths > MAX_PATHS)
        refuse('This network is too intricate to solve. Combine some tasks.');
      let push = INF;
      for (let v = T; v !== S; ) {
        const a = via[v];
        if (to[a] === v) {
          push = Math.min(push, cap[a] - flow[a]);
          v = from[a];
        } else {
          push = Math.min(push, flow[a]);
          v = to[a];
        }
      }
      if (push === INF) return points;
      for (let v = T; v !== S; ) {
        const a = via[v];
        if (to[a] === v) {
          flow[a] += push;
          v = from[a];
        } else {
          flow[a] -= push;
          v = to[a];
        }
      }
    }
    let delta = INF;
    for (let a = 0; a < from.length; a++) {
      const u = seen[from[a]];
      const v = seen[to[a]];
      if (u === v) continue;
      const g = gap(a);
      if (u && g > eps && cap[a] - flow[a] > flowEps) delta = Math.min(delta, g);
      if (v && g < -eps && flow[a] > flowEps) delta = Math.min(delta, -g);
    }
    if (delta === INF) return points;
    for (let v = 0; v <= T; v++) if (!seen[v]) time[v] -= delta;
    points.push(point());
  }
  refuse('This network is too intricate to solve. Combine some tasks.');
}

/** The cheapest schedule for a duration between the curve's ends. */
export function at(points: Point[], time: number): Point {
  if (time >= points[0].time) return points[0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (time >= b.time) {
      const w = (a.time - time) / (a.time - b.time);
      return {
        time,
        extra: a.extra + w * (b.extra - a.extra),
        durations: a.durations.map((d, k) => d + w * (b.durations[k] - d)),
      };
    }
  }
  return points[points.length - 1];
}
