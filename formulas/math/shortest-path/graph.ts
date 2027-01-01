export interface Edge {
  a: number;
  b: number;
  w: number;
}
interface Arc {
  to: number;
  w: number;
  e: number;
}

function arcs(n: number, edges: Edge[], directed: boolean): Arc[][] {
  const out: Arc[][] = Array.from({ length: n }, () => []);
  edges.forEach(({ a, b, w }, e) => {
    out[a].push({ to: b, w, e });
    if (!directed) out[b].push({ to: a, w, e });
  });
  return out;
}

export interface Paths {
  dist: number[];
  /** The edge that reaches each node, and the node before it. */
  via: number[];
  prev: number[];
  cycle: boolean;
}

/** Dijkstra's algorithm, or Bellman–Ford when some weight is negative. */
export function shortest(n: number, edges: Edge[], directed: boolean, s: number): Paths {
  const adj = arcs(n, edges, directed);
  const dist = new Array<number>(n).fill(Infinity);
  const via = new Array<number>(n).fill(-1);
  const prev = new Array<number>(n).fill(-1);
  dist[s] = 0;
  let scale = 0;
  let negative = false;
  for (const e of edges) {
    scale = Math.max(scale, Math.abs(e.w));
    if (e.w < 0) negative = true;
  }
  if (!negative) {
    const done = new Uint8Array(n);
    for (;;) {
      let u = -1;
      for (let i = 0; i < n; i++)
        if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0) break;
      done[u] = 1;
      for (const { to, w, e } of adj[u])
        if (dist[u] + w < dist[to]) {
          dist[to] = dist[u] + w;
          via[to] = e;
          prev[to] = u;
        }
    }
    return { dist, via, prev, cycle: false };
  }
  const eps = 1e-12 * scale;
  for (let round = 0; round <= n; round++) {
    let moved = false;
    for (let u = 0; u < n; u++) {
      if (dist[u] === Infinity) continue;
      for (const { to, w, e } of adj[u])
        if (dist[u] + w < dist[to] - eps) {
          dist[to] = dist[u] + w;
          via[to] = e;
          prev[to] = u;
          moved = true;
        }
    }
    if (!moved) return { dist, via, prev, cycle: false };
  }
  return { dist, via, prev, cycle: true };
}

/** Edges from the source to `t`, in order. */
export function pathTo(p: Paths, t: number): number[] {
  const out: number[] = [];
  for (let v = t; p.via[v] >= 0; v = p.prev[v]) out.push(p.via[v]);
  return out.reverse();
}

/** Kruskal's minimum spanning forest. */
export function kruskal(n: number, edges: Edge[]): number[] {
  const up = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (up[x] !== x) {
      up[x] = up[up[x]];
      x = up[x];
    }
    return x;
  };
  const out: number[] = [];
  const order = edges.map((_, i) => i).sort((i, j) => edges[i].w - edges[j].w || i - j);
  for (const i of order) {
    const [a, b] = [find(edges[i].a), find(edges[i].b)];
    if (a === b) continue;
    up[a] = b;
    out.push(i);
  }
  return out;
}

/**
 * Chu–Liu/Edmonds: the cheapest set of edges reaching every node from `root`. Every node
 * must be reachable. Returns indexes into `edges`.
 */
export function edmonds(n: number, edges: Edge[], root: number): number[] {
  const into = new Array<number>(n).fill(-1);
  edges.forEach((e, i) => {
    if (e.a !== e.b && e.b !== root && (into[e.b] < 0 || e.w < edges[into[e.b]].w)) into[e.b] = i;
  });
  // Find one cycle among the chosen edges.
  const mark = new Array<number>(n).fill(-1);
  let cycle: number[] = [];
  for (let v = 0; v < n && !cycle.length; v++) {
    let u = v;
    while (u !== root && mark[u] < 0) {
      mark[u] = v;
      u = edges[into[u]].a;
    }
    if (u !== root && mark[u] === v) {
      cycle = [u];
      for (let x = edges[into[u]].a; x !== u; x = edges[into[x]].a) cycle.push(x);
    }
  }
  if (!cycle.length) return into.filter((i) => i >= 0);

  const inside = new Uint8Array(n);
  for (const v of cycle) inside[v] = 1;
  const id = new Array<number>(n);
  let m = 1;
  for (let v = 0; v < n; v++) id[v] = inside[v] ? 0 : m++;
  const inner: Edge[] = [];
  const orig: number[] = [];
  edges.forEach((e, i) => {
    if (id[e.a] === id[e.b]) return;
    inner.push({ a: id[e.a], b: id[e.b], w: inside[e.b] ? e.w - edges[into[e.b]].w : e.w });
    orig.push(i);
  });
  const chosen = edmonds(m, inner, id[root]).map((i) => orig[i]);
  const entry = chosen.find((i) => inside[edges[i].b])!;
  for (const v of cycle) if (v !== edges[entry].b) chosen.push(into[v]);
  return chosen;
}

export interface Flow {
  value: number;
  /** Flow along each edge; negative when it runs from b to a. */
  flow: number[];
  /** Whether each node lies on the source side of the minimum cut. */
  side: boolean[];
}

/** Dinic's maximum flow. */
export function maxFlow(n: number, edges: Edge[], directed: boolean, s: number, t: number): Flow {
  const to: number[] = [];
  const cap: number[] = [];
  const adj: number[][] = Array.from({ length: n }, () => []);
  let scale = 0;
  for (const e of edges) {
    adj[e.a].push(to.length);
    to.push(e.b);
    cap.push(e.w);
    adj[e.b].push(to.length);
    to.push(e.a);
    cap.push(directed ? 0 : e.w);
    scale = Math.max(scale, e.w);
  }
  const eps = 1e-13 * scale;
  const level = new Int32Array(n);
  const next = new Int32Array(n);
  const layers = () => {
    level.fill(-1);
    level[s] = 0;
    const q = [s];
    for (let h = 0; h < q.length; h++)
      for (const k of adj[q[h]])
        if (cap[k] > eps && level[to[k]] < 0) {
          level[to[k]] = level[q[h]] + 1;
          q.push(to[k]);
        }
    return level[t] >= 0;
  };
  const push = (u: number, f: number): number => {
    if (u === t) return f;
    for (; next[u] < adj[u].length; next[u]++) {
      const k = adj[u][next[u]];
      if (cap[k] > eps && level[to[k]] === level[u] + 1) {
        const got = push(to[k], Math.min(f, cap[k]));
        if (got > 0) {
          cap[k] -= got;
          cap[k ^ 1] += got;
          return got;
        }
      }
    }
    return 0;
  };
  let value = 0;
  while (layers()) {
    next.fill(0);
    for (let f = push(s, Infinity); f > 0; f = push(s, Infinity)) value += f;
  }
  const flow = edges.map((e, i) => {
    const f = e.w - cap[2 * i];
    return Math.abs(f) <= eps ? 0 : f;
  });
  return { value, flow, side: Array.from(level, (l) => l >= 0) };
}
