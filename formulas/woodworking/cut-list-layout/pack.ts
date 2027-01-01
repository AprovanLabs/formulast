// Packing on whole numbers. Sizes here already include one kerf, and so does the stock,
// which leaves a kerf between neighbours and none at the far edge.

export interface Item {
  /** Index of the input row. */
  row: number;
  w: number;
  h: number;
  turn: boolean;
}
export interface Placed {
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  turned: boolean;
}
/** A straight cut across a panel. `across` cuts run along y at position x = at. */
export interface Cut {
  across: boolean;
  at: number;
  /** The panel being cut. */
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Bin {
  parts: Placed[];
  cuts: Cut[];
  free: Rect[];
}
export interface Packing {
  bins: Bin[];
  bound: number;
  proven: boolean;
}

const area = (r: { w: number; h: number }) => r.w * r.h;
const used = (b: Bin) => b.parts.reduce((t, p) => t + area(p), 0);

/** Fewer bins first, then the emptiest last bin, then the largest single offcut. */
function better(a: Bin[], b: Bin[]): boolean {
  if (a.length !== b.length) return a.length < b.length;
  const low = (bs: Bin[]) => Math.min(...bs.map(used));
  const [la, lb] = [low(a), low(b)];
  if (la !== lb) return la < lb;
  const top = (bs: Bin[]) => {
    let m = 0;
    for (const x of bs) for (const r of x.free) m = Math.max(m, area(r));
    return m;
  };
  return top(a) > top(b);
}

// ---------- 1D ----------

/** Martello and Toth's L2 bound. Sizes descend. */
export function bound1d(sizes: number[], C: number): number {
  const total = sizes.reduce((a, b) => a + b, 0);
  let best = Math.ceil(total / C);
  for (const a of new Set(sizes)) {
    if (a > C / 2) break;
    let [j1, j2, s2, s3] = [0, 0, 0, 0];
    for (const s of sizes) {
      if (s > C - a) j1++;
      else if (s > C / 2) {
        j2++;
        s2 += s;
      } else if (s >= a) s3 += s;
    }
    best = Math.max(best, j1 + j2 + Math.max(0, Math.ceil((s3 - (j2 * C - s2)) / C)));
  }
  return best;
}

export function pack1d(items: Item[], C: number, steps = 12000): Packing {
  const order = items.slice().sort((a, b) => b.w - a.w || a.row - b.row);
  const sizes = order.map((i) => i.w);
  const n = sizes.length;
  const bound = bound1d(sizes, C);

  // Best fit decreasing.
  let load: number[] = [];
  let where = new Array<number>(n);
  sizes.forEach((s, i) => {
    let b = -1;
    for (let k = 0; k < load.length; k++)
      if (load[k] + s <= C && (b < 0 || load[k] > load[b])) b = k;
    if (b < 0) b = load.push(0) - 1;
    load[b] += s;
    where[i] = b;
  });
  let count = load.length;
  let proven = count === bound;

  if (!proven) {
    const rest = new Array<number>(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) rest[i] = rest[i + 1] + sizes[i];
    const cur = new Array<number>(n);
    load = [];
    let left = steps;
    let stop = false;
    const dfs = (i: number, slack: number) => {
      if (stop) return;
      if (--left < 0) {
        stop = true;
        return;
      }
      if (i === n) {
        count = load.length;
        where = cur.slice();
        if (count === bound) stop = true;
        return;
      }
      const s = sizes[i];
      // Bins still needed at best.
      if (load.length + Math.max(0, Math.ceil((rest[i] - slack) / C)) >= count) return;
      const tried: number[] = [];
      left -= load.length >> 3;
      for (let k = 0; k < load.length; k++) {
        const l = load[k];
        if (l + s > C || tried.includes(l)) continue;
        tried.push(l);
        load[k] = l + s;
        cur[i] = k;
        dfs(i + 1, slack - s);
        load[k] = l;
        if (stop || l + s === C) return;
      }
      if (load.length + 1 < count) {
        cur[i] = load.length;
        load.push(s);
        dfs(i + 1, slack + C - s);
        load.pop();
      }
    };
    dfs(0, 0);
    proven = left >= 0 || count === bound;
  }

  const bins: Bin[] = Array.from({ length: count }, () => ({ parts: [], cuts: [], free: [] }));
  const at = new Array<number>(count).fill(0);
  order.forEach((it, i) => {
    const b = where[i];
    const x = at[b];
    bins[b].parts.push({ row: it.row, x, y: 0, w: it.w, h: 1, turned: false });
    if (x + it.w < C) bins[b].cuts.push({ across: true, at: x + it.w, x, y: 0, w: C - x, h: 1 });
    at[b] = x + it.w;
  });
  bins.forEach((b, k) => {
    if (at[k] < C) b.free.push({ x: at[k], y: 0, w: C - at[k], h: 1 });
  });
  return { bins: tidy(bins), bound: proven ? count : bound, proven };
}

const tidy = (bins: Bin[]) => bins.slice().sort((a, b) => used(b) - used(a));

// ---------- 2D ----------

interface Node extends Rect {
  cut?: { across: boolean; at: number; a: Node; b: Node };
  part?: Placed;
}

function split(n: Node, across: boolean, size: number): [Node, Node] {
  const a: Node = across
    ? { x: n.x, y: n.y, w: size, h: n.h }
    : { x: n.x, y: n.y, w: n.w, h: size };
  const b: Node = across
    ? { x: n.x + size, y: n.y, w: n.w - size, h: n.h }
    : { x: n.x, y: n.y + size, w: n.w, h: n.h - size };
  n.cut = { across, at: across ? n.x + size : n.y + size, a, b };
  return [a, b];
}

/** Cuts are listed so that each panel exists before it is cut. */
function flatten(root: Node): Bin {
  const bin: Bin = { parts: [], cuts: [], free: [] };
  const walk = (n: Node) => {
    if (n.cut) {
      bin.cuts.push({ across: n.cut.across, at: n.cut.at, x: n.x, y: n.y, w: n.w, h: n.h });
      walk(n.cut.a);
      walk(n.cut.b);
    } else if (n.part) bin.parts.push(n.part);
    else bin.free.push({ x: n.x, y: n.y, w: n.w, h: n.h });
  };
  walk(root);
  return bin;
}

interface Sheet {
  root: Node;
  free: Node[];
}

function place(sh: Sheet, idx: number, it: Item, turned: boolean, acrossFirst: boolean) {
  const n = sh.free[idx];
  const [w, h] = turned ? [it.h, it.w] : [it.w, it.h];
  sh.free.splice(idx, 1);
  let cur = n;
  const steps = acrossFirst ? [true, false] : [false, true];
  for (const across of steps) {
    const [have, want] = across ? [cur.w, w] : [cur.h, h];
    if (have > want) {
      const [a, b] = split(cur, across, want);
      sh.free.push(b);
      cur = a;
    }
  }
  cur.part = { row: it.row, x: cur.x, y: cur.y, w, h, turned };
}

const newSheet = (W: number, H: number): Sheet => {
  const root: Node = { x: 0, y: 0, w: W, h: H };
  return { root, free: [root] };
};

/** Whether to turn a part that opens a new sheet. */
function leans(it: Item, W: number, H: number, lean: number): boolean {
  if (lean === 1) return it.h > it.w;
  if (lean === 2) return it.w > it.h;
  if (lean === 3) return false;
  // Whichever way fits more copies on an empty sheet.
  const copies = (w: number, h: number) => Math.floor(W / w) * Math.floor(H / h);
  return copies(it.h, it.w) > copies(it.w, it.h);
}

/** Guillotine packing after Jylänki: choose a free rectangle, place, split the rest in two. */
function guillotine(
  items: Item[],
  W: number,
  H: number,
  fit: number,
  rule: number,
  lean: number,
  meter: { n: number },
): Bin[] {
  const sheets: Sheet[] = [];
  for (const it of items) {
    let [bs, bi, bt, score] = [-1, -1, false, Infinity];
    meter.n += 4 + sheets.length;
    const first = it.turn && leans(it, W, H, lean) ? 1 : 0;
    for (let s = 0; s < sheets.length; s++) {
      const free = sheets[s].free;
      meter.n += free.length;
      for (let i = 0; i < free.length; i++) {
        const f = free[i];
        for (let k = 0; k < (it.turn ? 2 : 1); k++) {
          const t = k ^ first;
          const dw = f.w - (t ? it.h : it.w);
          const dh = f.h - (t ? it.w : it.h);
          if (dw < 0 || dh < 0) continue;
          const v =
            fit === 0 ? f.w * f.h - it.w * it.h : fit === 1 ? Math.min(dw, dh) : Math.max(dw, dh);
          if (v < score) {
            score = v;
            bs = s;
            bi = i;
            bt = t === 1;
          }
        }
      }
      if (bs >= 0 && fit === 3) break;
    }
    if (bs < 0) {
      sheets.push(newSheet(W, H));
      bs = sheets.length - 1;
      bi = 0;
      bt = it.turn && leans(it, W, H, lean);
    }
    const f = sheets[bs].free[bi];
    const dw = f.w - (bt ? it.h : it.w);
    const dh = f.h - (bt ? it.w : it.h);
    const across =
      rule === 0
        ? f.w <= f.h // shorter axis
        : rule === 1
          ? dw <= dh // shorter leftover
          : rule === 2
            ? f.w * dh > dw * f.h // keep the larger piece whole
            : rule === 4; // 3 rips along the length first, 4 cuts across it
    place(sheets[bs], bi, it, bt, across);
  }
  return sheets.map((s) => flatten(s.root));
}

/** Strips ripped along the length, then crosscut: the usual way to break down a sheet. */
function strips(items: Item[], W: number, H: number, lean: number, meter: { n: number }): Bin[] {
  interface Strip {
    node: Node;
    h: number;
    left: number;
  }
  const sheets: { root: Node; rest: Node | null; strips: Strip[] }[] = [];
  const orient = (it: Item) => it.turn && leans(it, W, H, lean);
  const list = items
    .map((it) => ({ it, t: orient(it) }))
    .sort((a, b) => (b.t ? b.it.w : b.it.h) - (a.t ? a.it.w : a.it.h) || area(b.it) - area(a.it));
  const put = (st: Strip, it: Item, t: boolean) => {
    const [w, h] = t ? [it.h, it.w] : [it.w, it.h];
    let cell = st.node;
    if (w < cell.w) {
      const [a, b] = split(cell, true, w);
      cell = a;
      st.node = b;
    }
    st.left -= w;
    if (h < cell.h) cell = split(cell, false, h)[0];
    cell.part = { row: it.row, x: cell.x, y: cell.y, w, h, turned: t };
  };
  for (const { it, t } of list) {
    let best: Strip | null = null;
    let bt = t;
    let gap = Infinity;
    meter.n += 4;
    for (const sh of sheets) {
      meter.n += 1 + sh.strips.length;
      for (const st of sh.strips)
        for (const r of it.turn ? [t, !t] : [t]) {
          const [w, h] = r ? [it.h, it.w] : [it.w, it.h];
          if (w <= st.left && h <= st.h && st.h - h < gap) {
            gap = st.h - h;
            best = st;
            bt = r;
          }
        }
    }
    if (!best) {
      const h = t ? it.w : it.h;
      let sh = sheets.find((s) => s.rest && s.rest.h >= h);
      if (!sh) {
        const root: Node = { x: 0, y: 0, w: W, h: H };
        sh = { root, rest: root, strips: [] };
        sheets.push(sh);
      }
      let node = sh.rest!;
      if (h < node.h) [node, sh.rest] = split(node, false, h);
      else sh.rest = null;
      best = { node, h, left: W };
      sh.strips.push(best);
    }
    put(best, it, bt);
  }
  return sheets.map((s) => flatten(s.root));
}

export function bound2d(items: Item[], W: number, H: number): number {
  const total = items.reduce((t, i) => t + area(i), 0);
  let b = Math.ceil(total / (W * H));
  // Past the safe integers, areas are approximate, so the bound must err low.
  if (Math.max(total, W * H) > 2 ** 50) b = Math.max(1, Math.ceil((total / (W * H)) * (1 - 1e-12)));
  // Parts wider and taller than half the stock can't share.
  const half = (w: number, h: number) => w * 2 > W && h * 2 > H;
  const big = items.filter((i) => half(i.w, i.h) && (!i.turn || half(i.h, i.w))).length;
  b = Math.max(b, big);
  if (items.every((i) => !i.turn)) {
    // Parts taller than half the stock pack like a 1D problem along the width, and vice versa.
    const tall = items
      .filter((i) => i.h * 2 > H)
      .map((i) => i.w)
      .sort((x, y) => y - x);
    const wide = items
      .filter((i) => i.w * 2 > W)
      .map((i) => i.h)
      .sort((x, y) => y - x);
    if (tall.length) b = Math.max(b, bound1d(tall, W));
    if (wide.length) b = Math.max(b, bound1d(wide, H));
  }
  return b;
}

const mirror = (b: Bin): Bin => ({
  parts: b.parts.map((p) => ({ ...p, x: p.y, y: p.x, w: p.h, h: p.w })),
  free: b.free.map((r) => ({ x: r.y, y: r.x, w: r.h, h: r.w })),
  cuts: b.cuts.map((c) => ({ across: !c.across, at: c.at, x: c.y, y: c.x, w: c.h, h: c.w })),
});

export function pack2d(
  given: Item[],
  W: number,
  H: number,
  stripsOnly = false,
  budget = 30000,
): Packing {
  // Parts that fit only one way are fixed that way, and the turn is restored at the end.
  const forced = new Set<number>();
  const items = given.map((i) => {
    if (!i.turn) return i;
    const straight = i.w <= W && i.h <= H;
    if (straight && i.h <= W && i.w <= H && i.w !== i.h) return i;
    if (straight) return { ...i, turn: false };
    forced.add(i.row);
    return { row: i.row, w: i.h, h: i.w, turn: false };
  });
  const meter = { n: 0 };
  const long = (i: Item) => Math.max(i.w, i.h);
  const short = (i: Item) => Math.min(i.w, i.h);
  const keys: [(i: Item) => number, (i: Item) => number][] = [
    [area, long],
    [long, short],
    [short, long],
    [(i) => i.h, (i) => i.w],
    [(i) => i.w, (i) => i.h],
    [(i) => i.w + i.h, area],
  ];
  const turns = items.some((i) => i.turn);
  const leanings = turns ? [1, 2, 0] : [1];
  let best = strips(items, W, H, 1, meter);
  const bound = bound2d(items, W, H);
  const offer = (b: Bin[]) => {
    if (better(b, best)) best = b;
  };
  // Either side of each part along the strip. Strips run across the sheet only when the
  // pattern is free, since "long strips first" promises rips along the length.
  const flip = items.map((i) => ({ ...i, w: i.h, h: i.w }));
  for (const lean of stripsOnly && turns ? [1, 2, 0, 3] : leanings) {
    if (lean !== 1) offer(strips(items, W, H, lean, meter));
    if (!stripsOnly) offer(strips(flip, H, W, lean, meter).map(mirror));
  }
  if (!stripsOnly) {
    const sorted = keys.map(([k, k2]) =>
      items.slice().sort((a, b) => k(b) - k(a) || k2(b) - k2(a) || a.row - b.row),
    );
    // Spread the budget over orders and fits before trying every combination.
    outer: for (let round = 0; round < 12; round++)
      for (let o = 0; o < sorted.length; o++) {
        if (meter.n > budget) break outer;
        if (best.length === 1 && o > 2) continue;
        const v = (round * 7 + o * 3) % 20;
        const lean = turns ? (round + o) % 3 : 3;
        offer(guillotine(sorted[o], W, H, v % 4, Math.floor(v / 4), lean, meter));
      }
  }
  if (forced.size)
    for (const b of best) for (const p of b.parts) if (forced.has(p.row)) p.turned = true;
  return { bins: tidy(best), bound, proven: best.length === bound };
}
