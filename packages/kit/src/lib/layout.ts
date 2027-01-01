// Arranging shapes: treemaps, flow diagrams, trees, and packed rectangles.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Splits a rectangle into one rectangle per value, in the same order, with areas in proportion. */
export function squarify(values: readonly number[], box: Rect): Rect[] {
  const out: Rect[] = values.map(() => ({ x: box.x, y: box.y, w: 0, h: 0 }));
  const order = values
    .map((_, i) => i)
    .filter((i) => values[i] > 0)
    .sort((a, b) => values[b] - values[a] || a - b);
  let total = 0;
  for (const i of order) total += values[i];
  if (!(total > 0) || box.w <= 0 || box.h <= 0) return out;
  const k = (box.w * box.h) / total;
  let { x, y, w, h } = box;
  let i = 0;
  while (i < order.length) {
    const side = Math.min(w, h) || 1;
    let sum = 0;
    let worst = Infinity;
    let j = i;
    while (j < order.length) {
      const a = values[order[j]] * k;
      const s = sum + a;
      const big = values[order[i]] * k;
      const ratio = Math.max((side * side * big) / (s * s), (s * s) / (side * side * a));
      if (j > i && ratio > worst) break;
      worst = ratio;
      sum = s;
      j++;
    }
    const thick = sum / side;
    let at = 0;
    for (let n = i; n < j; n++) {
      const len = (values[order[n]] * k) / thick;
      out[order[n]] =
        w >= h ? { x, y: y + at, w: thick, h: len } : { x: x + at, y, w: len, h: thick };
      at += len;
    }
    if (w >= h) {
      x += thick;
      w -= thick;
    } else {
      y += thick;
      h -= thick;
    }
    i = j;
  }
  return out;
}

export interface Link {
  from: string;
  to: string;
  value: number;
}

/** The links that close a cycle, as indexes. Empty when the links form no cycle. */
export function cycles(links: readonly { from: string; to: string }[]): number[] {
  const out = new Map<string, number[]>();
  links.forEach((l, i) => {
    const list = out.get(l.from);
    if (list) list.push(i);
    else out.set(l.from, [i]);
  });
  const state = new Map<string, number>();
  const back: number[] = [];
  for (const start of out.keys()) {
    if (state.has(start)) continue;
    const stack: [string, number][] = [[start, 0]];
    state.set(start, 1);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const list = out.get(top[0]) ?? [];
      if (top[1] >= list.length) {
        state.set(top[0], 2);
        stack.pop();
        continue;
      }
      const i = list[top[1]++];
      const to = links[i].to;
      const st = state.get(to);
      if (st === 1) back.push(i);
      else if (!st) {
        state.set(to, 1);
        stack.push([to, 0]);
      }
    }
  }
  return back.sort((a, b) => a - b);
}

export interface FlowNode {
  name: string;
  /** Column from the left. */
  layer: number;
  value: number;
  x: number;
  y: number;
  h: number;
}
export interface FlowLink extends Link {
  /** Index into the links given. */
  index: number;
  source: FlowNode;
  target: FlowNode;
  /** Top of the band where it leaves and where it arrives. */
  y0: number;
  y1: number;
  h: number;
}

/**
 * Places nodes and bands of a Sankey diagram in a box. Links without a positive value and
 * links that close a cycle are left out.
 */
export function sankey(
  links: readonly Link[],
  width: number,
  height: number,
  { node = 12, gap = 12 }: { node?: number; gap?: number } = {},
): { nodes: FlowNode[]; links: FlowLink[] } {
  const kept = links.map((l, index) => ({ ...l, index })).filter((l) => l.value > 0);
  const back = new Set(cycles(kept));
  const use = kept.filter((_, i) => !back.has(i));
  const map = new Map<string, FlowNode & { inn: number; out: number }>();
  const get = (name: string) => {
    let n = map.get(name);
    if (!n) {
      n = { name, layer: 0, value: 0, x: 0, y: 0, h: 0, inn: 0, out: 0 };
      map.set(name, n);
    }
    return n;
  };
  const waiting = new Map<string, number>();
  const next = new Map<string, string[]>();
  for (const l of use) {
    get(l.from).out += l.value;
    get(l.to).inn += l.value;
    waiting.set(l.to, (waiting.get(l.to) ?? 0) + 1);
    next.set(l.from, [...(next.get(l.from) ?? []), l.to]);
  }
  const queue = [...map.keys()].filter((k) => !waiting.has(k));
  for (let i = 0; i < queue.length; i++)
    for (const t of next.get(queue[i]) ?? []) {
      map.get(t)!.layer = Math.max(map.get(t)!.layer, map.get(queue[i])!.layer + 1);
      waiting.set(t, waiting.get(t)! - 1);
      if (!waiting.get(t)) queue.push(t);
    }
  const nodes = [...map.values()];
  if (!nodes.length) return { nodes: [], links: [] };
  const last = Math.max(...nodes.map((n) => n.layer));
  const layers: (typeof nodes)[] = Array.from({ length: last + 1 }, () => []);
  for (const n of nodes) {
    if (!n.out) n.layer = last;
    n.value = Math.max(n.inn, n.out);
    n.x = last ? (n.layer / last) * (width - node) : 0;
    layers[n.layer].push(n);
  }
  const most = Math.max(...layers.map((l) => l.length));
  const g = most > 1 ? Math.min(gap, (height * 0.4) / (most - 1)) : 0;
  const k = Math.min(
    ...layers
      .filter((l) => l.length)
      .map((l) => (height - g * (l.length - 1)) / l.reduce((t, n) => t + n.value, 0)),
  );
  const stack = (l: typeof nodes) => {
    let y = 0;
    for (const n of l) {
      n.y = Math.max(y, n.y);
      y = n.y + n.h + g;
    }
    y = height;
    for (let i = l.length - 1; i >= 0; i--) {
      l[i].y = Math.max(0, Math.min(l[i].y, y - l[i].h));
      y = l[i].y - g;
    }
  };
  for (const l of layers) {
    const used = l.reduce((t, n) => t + n.value * k, 0) + g * (l.length - 1);
    let y = (height - used) / 2;
    for (const n of l) {
      n.h = n.value * k;
      n.y = y;
      y += n.h + g;
    }
  }
  const placed: FlowLink[] = use.map((l) => ({
    ...l,
    source: map.get(l.from)!,
    target: map.get(l.to)!,
    y0: 0,
    y1: 0,
    h: l.value * k,
  }));
  const mid = (n: FlowNode) => n.y + n.h / 2;
  for (let pass = 0; pass < 6; pass++) {
    const fwd = pass % 2 === 0;
    const order = fwd ? layers.slice(1) : layers.slice(0, -1).reverse();
    for (const l of order) {
      for (const n of l) {
        let [t, w] = [0, 0];
        for (const e of placed)
          if ((fwd ? e.target : e.source) === n) {
            t += mid(fwd ? e.source : e.target) * e.value;
            w += e.value;
          }
        if (w) n.y += (t / w - mid(n)) * 0.8;
      }
      l.sort((a, b) => mid(a) - mid(b));
      stack(l);
    }
  }
  for (const n of nodes) {
    let y = n.y;
    for (const e of placed.filter((e) => e.source === n).sort((a, b) => a.target.y - b.target.y)) {
      e.y0 = y;
      y += e.h;
    }
    y = n.y;
    for (const e of placed.filter((e) => e.target === n).sort((a, b) => a.source.y - b.source.y)) {
      e.y1 = y;
      y += e.h;
    }
  }
  return { nodes, links: placed };
}

export interface TreeNode {
  /** Index of the node given. */
  index: number;
  parent: number;
  depth: number;
  /** Position across the tree, in leaf widths from 0. */
  across: number;
  children: number[];
}

/** Places a forest from each node's parent index, or -1 for a root. Nodes in a cycle are left out. */
export function treeLayout(parents: readonly number[]): TreeNode[] {
  const nodes: TreeNode[] = parents.map((parent, index) => ({
    index,
    parent: parent >= 0 && parent < parents.length && parent !== index ? parent : -1,
    depth: 0,
    across: 0,
    children: [],
  }));
  for (const n of nodes) if (n.parent >= 0) nodes[n.parent].children.push(n.index);
  const order: TreeNode[] = [];
  const stack = nodes.filter((n) => n.parent < 0).reverse();
  while (stack.length) {
    const n = stack.pop()!;
    order.push(n);
    for (let i = n.children.length - 1; i >= 0; i--) {
      const c = nodes[n.children[i]];
      c.depth = n.depth + 1;
      stack.push(c);
    }
  }
  let leaf = 0;
  for (const n of order) if (!n.children.length) n.across = leaf++;
  for (let i = order.length - 1; i >= 0; i--) {
    const n = order[i];
    if (n.children.length)
      n.across =
        (nodes[n.children[0]].across + nodes[n.children[n.children.length - 1]].across) / 2;
  }
  return order;
}

/** The area two rectangles share. */
export function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** The area covered by rectangles taken together, counting overlaps once. */
export function unionArea(rects: readonly Rect[]): number {
  const live = rects.filter((r) => r.w > 0 && r.h > 0);
  const xs = [...new Set(live.flatMap((r) => [r.x, r.x + r.w]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    const spans = live
      .filter((r) => r.x <= xs[i] && r.x + r.w >= xs[i + 1])
      .map((r) => [r.y, r.y + r.h])
      .sort((a, b) => a[0] - b[0]);
    let end = -Infinity;
    let len = 0;
    for (const [a, b] of spans) {
      if (b > end) len += b - Math.max(a, end);
      end = Math.max(end, b);
    }
    area += len * (xs[i + 1] - xs[i]);
  }
  return area;
}

export interface Placed extends Rect {
  index: number;
  /** Which sheet it landed on, from 0. */
  sheet: number;
  turned: boolean;
}

/**
 * Packs rectangles onto sheets of one size, largest first, keeping `gap` between them. A
 * heuristic: `left` lists the indexes of rectangles that fit no sheet.
 */
export function pack(
  items: readonly { w: number; h: number }[],
  width: number,
  height: number,
  { gap = 0, turn = true, sheets = 50 }: { gap?: number; turn?: boolean; sheets?: number } = {},
): { placed: Placed[]; left: number[]; sheets: number } {
  const W = width + gap;
  const H = height + gap;
  const eps = 1e-9 * Math.max(W, H);
  const free: Rect[][] = [];
  const placed: Placed[] = [];
  const left: number[] = [];
  const order = items
    .map((_, i) => i)
    .sort((a, b) => items[b].w * items[b].h - items[a].w * items[a].h || a - b);
  const find = (space: Rect[], w: number, h: number) => {
    let best: { r: Rect; turned: boolean; score: number } | null = null;
    for (const f of space)
      for (const turned of turn && w !== h ? [false, true] : [false]) {
        const [a, b] = turned ? [h + gap, w + gap] : [w + gap, h + gap];
        if (a > f.w + eps || b > f.h + eps) continue;
        const score = Math.min(f.w - a, f.h - b);
        if (!best || score < best.score)
          best = { r: { x: f.x, y: f.y, w: a, h: b }, turned, score };
      }
    return best;
  };
  const inside = (a: Rect, b: Rect) =>
    a.x >= b.x - eps &&
    a.y >= b.y - eps &&
    a.x + a.w <= b.x + b.w + eps &&
    a.y + a.h <= b.y + b.h + eps;
  const split = (space: Rect[], r: Rect) => {
    const out: Rect[] = [];
    for (const f of space) {
      if (
        r.x >= f.x + f.w - eps ||
        r.x + r.w <= f.x + eps ||
        r.y >= f.y + f.h - eps ||
        r.y + r.h <= f.y + eps
      ) {
        out.push(f);
        continue;
      }
      if (r.x > f.x + eps) out.push({ x: f.x, y: f.y, w: r.x - f.x, h: f.h });
      if (r.x + r.w < f.x + f.w - eps)
        out.push({ x: r.x + r.w, y: f.y, w: f.x + f.w - r.x - r.w, h: f.h });
      if (r.y > f.y + eps) out.push({ x: f.x, y: f.y, w: f.w, h: r.y - f.y });
      if (r.y + r.h < f.y + f.h - eps)
        out.push({ x: f.x, y: r.y + r.h, w: f.w, h: f.y + f.h - r.y - r.h });
    }
    return out.filter(
      (a, i) => !out.some((b, j) => i !== j && inside(a, b) && (j < i || !inside(b, a))),
    );
  };
  for (const i of order) {
    const { w, h } = items[i];
    let hit: ReturnType<typeof find> = null;
    let s = 0;
    for (; s < free.length; s++) {
      hit = find(free[s], w, h);
      if (hit) break;
    }
    if (!hit && free.length < sheets && w > 0 && h > 0) {
      const fresh = [{ x: 0, y: 0, w: W, h: H }];
      hit = find(fresh, w, h);
      if (hit) free.push(fresh);
    }
    if (!hit) {
      left.push(i);
      continue;
    }
    free[s] = split(free[s], hit.r);
    placed.push({
      index: i,
      sheet: s,
      turned: hit.turned,
      x: hit.r.x,
      y: hit.r.y,
      w: hit.r.w - gap,
      h: hit.r.h - gap,
    });
  }
  return {
    placed: placed.sort((a, b) => a.index - b.index),
    left: left.sort((a, b) => a - b),
    sheets: free.length,
  };
}

export interface Bar {
  /** Where the bar starts and ends. */
  from: number;
  to: number;
  total: boolean;
}

/** Bars of a waterfall. A total row runs from zero to its own value, or to the sum so far. */
export function waterfall(
  values: readonly (number | null)[],
  totals: readonly boolean[] = [],
): Bar[] {
  let sum = 0;
  return values.map((v, i) => {
    if (totals[i]) {
      if (v !== null && v !== undefined) sum = v;
      return { from: 0, to: sum, total: true };
    }
    const from = sum;
    sum += v ?? 0;
    return { from, to: sum, total: false };
  });
}

/** Places the nodes of a network in a box. The same links always give the same picture. */
export function networkLayout(
  names: readonly string[],
  links: readonly { from: string; to: string }[],
  width: number,
  height: number,
): Map<string, { x: number; y: number }> {
  const n = names.length;
  const at = new Map(names.map((k, i) => [k, i]));
  const pts = names.map((_, i) => {
    const a = (2 * Math.PI * i) / Math.max(1, n) - Math.PI / 2;
    return { x: Math.cos(a), y: Math.sin(a) };
  });
  const seen = new Map<number, [number, number]>();
  for (const l of links) {
    const [a, b] = [at.get(l.from), at.get(l.to)];
    if (a === undefined || b === undefined || a === b) continue;
    const [i, j] = a < b ? [a, b] : [b, a];
    seen.set(i * n + j, [i, j]);
  }
  const edges = [...seen.values()];
  if (n > 6) {
    const k = 1.6 / Math.sqrt(n);
    const rounds = Math.max(40, Math.min(200, Math.floor(400_000 / (n * n))));
    for (let r = 0; r < rounds; r++) {
      const d = pts.map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const [dx, dy] = [pts[i].x - pts[j].x, pts[i].y - pts[j].y];
          const q = dx * dx + dy * dy + 1e-6;
          const f = (k * k) / q;
          d[i].x += dx * f;
          d[i].y += dy * f;
          d[j].x -= dx * f;
          d[j].y -= dy * f;
        }
      for (const [a, b] of edges) {
        const [dx, dy] = [pts[a].x - pts[b].x, pts[a].y - pts[b].y];
        const f = (0.6 * Math.sqrt(dx * dx + dy * dy)) / k;
        d[a].x -= dx * f;
        d[a].y -= dy * f;
        d[b].x += dx * f;
        d[b].y += dy * f;
      }
      const heat = 0.1 * (1 - r / rounds) + 0.005;
      pts.forEach((p, i) => {
        // Pull toward the middle keeps separate parts from drifting off.
        d[i].x -= p.x * 2.5;
        d[i].y -= p.y * 2.5;
        const len = Math.hypot(d[i].x, d[i].y) || 1;
        const m = Math.min(len, heat) / len;
        p.x += d[i].x * m;
        p.y += d[i].y * m;
      });
    }
  }
  const fit = (vs: number[], size: number) => {
    const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
    return (v: number) => (hi - lo < 1e-9 ? size / 2 : ((v - lo) / (hi - lo)) * size);
  };
  const fx = fit(
    pts.map((p) => p.x),
    width,
  );
  const fy = fit(
    pts.map((p) => p.y),
    height,
  );
  return new Map(names.map((k, i) => [k, { x: fx(pts[i].x), y: fy(pts[i].y) }]));
}
