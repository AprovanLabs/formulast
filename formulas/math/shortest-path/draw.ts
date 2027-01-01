import { formatNumber, seeded } from 'formulast';

const escapeXml = (t: string) =>
  t
    .replace(/[\ud800-\udbff][\udc00-\udfff]|[^\u0020-\ud7ff\ue000-\ufffd]/g, (m) =>
      m.length === 2 ? m : ' ',
    )
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
const f1 = (x: number) => x.toFixed(1);

export const DRAW_NODES = 30;
export const DRAW_EDGES = 70;

export interface Stroke {
  a: number;
  b: number;
  label: string;
  /** 0 plain, 1 highlighted, 2 cut. */
  kind: number;
}

/** Spring layout from a given start. */
function relax(x: number[], y: number[], links: [number, number][], rounds: number) {
  const n = x.length;
  const k = 1.6 / Math.sqrt(n);
  const dx = new Float64Array(n);
  const dy = new Float64Array(n);
  for (let it = 0; it < rounds; it++) {
    dx.fill(0);
    dy.fill(0);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const ex = x[i] - x[j];
        const ey = y[i] - y[j];
        const f = (k * k) / Math.max(1e-4, ex * ex + ey * ey);
        dx[i] += ex * f;
        dy[i] += ey * f;
        dx[j] -= ex * f;
        dy[j] -= ey * f;
      }
    for (const [a, b] of links) {
      const ex = x[a] - x[b];
      const ey = y[a] - y[b];
      const f = Math.sqrt(ex * ex + ey * ey) / k;
      dx[a] -= ex * f;
      dy[a] -= ey * f;
      dx[b] += ex * f;
      dy[b] += ey * f;
    }
    const heat = 0.2 * (1 - it / rounds) + 0.005;
    for (let i = 0; i < n; i++) {
      dx[i] -= x[i] * 0.3;
      dy[i] -= y[i] * 0.3;
      const len = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 1;
      const step = Math.min(len, heat) / len;
      x[i] += dx[i] * step;
      y[i] += dy[i] * step;
    }
  }
}

/** Crossings and nodes sitting on foreign edges. */
function clutter(x: number[], y: number[], links: [number, number][]) {
  const turn = (a: number, b: number, c: number) =>
    (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);
  let score = 0;
  const span = Math.max(...x) - Math.min(...x) + Math.max(...y) - Math.min(...y) || 1;
  links.forEach(([a, b], i) => {
    for (let j = i + 1; j < links.length; j++) {
      const [c, d] = links[j];
      if (a === c || a === d || b === c || b === d) continue;
      if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) score += 1;
    }
    const [ex, ey] = [x[b] - x[a], y[b] - y[a]];
    const l2 = ex * ex + ey * ey || 1;
    for (let v = 0; v < x.length; v++) {
      if (v === a || v === b) continue;
      const t = ((x[v] - x[a]) * ex + (y[v] - y[a]) * ey) / l2;
      if (t <= 0 || t >= 1) continue;
      if (Math.hypot(x[a] + t * ex - x[v], y[a] + t * ey - y[v]) < 0.04 * span) score += 2;
    }
  });
  return score;
}

/** The least cluttered of a few spring layouts, turned so that `from` sits left of `to`. */
function layout(n: number, strokes: Stroke[], from: number, to: number) {
  const seen = new Set<number>();
  const links: [number, number][] = [];
  for (const s of strokes) {
    const key = Math.min(s.a, s.b) * 100 + Math.max(s.a, s.b);
    if (!seen.has(key)) links.push([s.a, s.b]);
    seen.add(key);
  }
  const r = seeded(11);
  const tries = n <= 10 ? 12 : n <= 16 ? 4 : 1;
  const rounds = n <= 16 ? 100 : 120;
  let best = { x: [] as number[], y: [] as number[] };
  let low = Infinity;
  for (let t = 0; t < tries && low > 0; t++) {
    const slot = Array.from({ length: n }, (_, i) => i);
    if (t)
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [slot[i], slot[j]] = [slot[j], slot[i]];
      }
    const x = slot.map((i) => Math.cos((2 * Math.PI * i) / n + 0.3));
    const y = slot.map((i) => Math.sin((2 * Math.PI * i) / n + 0.3));
    relax(x, y, links, rounds);
    const c = tries > 1 ? clutter(x, y, links) : 0;
    if (c < low) {
      low = c;
      best = { x, y };
    }
  }
  const { x, y } = best;
  let [ex, ey] = [x[to] - x[from], y[to] - y[from]];
  if (from === to || Math.hypot(ex, ey) < 1e-6) {
    const mx = x.reduce((s, v) => s + v, 0) / n;
    const my = y.reduce((s, v) => s + v, 0) / n;
    [ex, ey] = [mx - x[from], my - y[from]];
  }
  const ang = -Math.atan2(ey, ex);
  const [c, s] = [Math.cos(ang), Math.sin(ang)];
  return { x: x.map((v, i) => v * c - y[i] * s), y: x.map((v, i) => v * s + y[i] * c) };
}

export const num = (v: number) => formatNumber(v);

/** `tone` per node: 0 plain, 1 on the route, 2 an endpoint. */
export function draw(
  names: string[],
  strokes: Stroke[],
  tone: number[],
  directed: boolean,
  from = 0,
  to = from,
) {
  const n = names.length;
  const { x, y } = layout(n, strokes, from, to);
  const [W, H] = [520, n > 12 ? 440 : 360];
  const [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
  const X = x.map((v) => (x1 > x0 ? 50 + ((v - x0) / (x1 - x0)) * (W - 100) : W / 2));
  const Y = y.map((v) => (y1 > y0 ? 30 + ((v - y0) / (y1 - y0)) * (H - 60) : H / 2));
  const text = names.map((t) => (t.length > 12 ? `${t.slice(0, 11)}…` : t));
  const half = text.map((t) => Math.max(12, t.length * 3.6 + 7));
  const ink = ['#b9b7ad', '#2340c8', '#b3261e'];

  // Where the segment from node i toward (tx, ty) leaves its box.
  const edge = (i: number, ux: number, uy: number) =>
    Math.min(half[i] / Math.max(1e-9, Math.abs(ux)), 12 / Math.max(1e-9, Math.abs(uy)));

  const pairs = new Map<number, number>();
  const key = (s: Stroke) => Math.min(s.a, s.b) * 1000 + Math.max(s.a, s.b);
  for (const s of strokes) pairs.set(key(s), (pairs.get(key(s)) ?? 0) + 1);
  const seen = new Map<number, number>();

  let lines = '';
  let labels = '';
  const order = strokes.map((_, i) => i);
  const drawn: [number, string][] = [];
  const taken = X.map((v, i) => [v - half[i], Y[i] - 12, v + half[i], Y[i] + 12]);
  const hit = (b: number[]) =>
    taken.reduce(
      (t, o) =>
        t +
        Math.max(0, Math.min(b[2], o[2]) - Math.max(b[0], o[0])) *
          Math.max(0, Math.min(b[3], o[3]) - Math.max(b[1], o[1])),
      0,
    );
  for (const i of order) {
    const s = strokes[i];
    const count = pairs.get(key(s))!;
    const at = seen.get(key(s)) ?? 0;
    seen.set(key(s), at + 1);
    const len = Math.hypot(X[s.b] - X[s.a], Y[s.b] - Y[s.a]) || 1;
    const [ux, uy] = [(X[s.b] - X[s.a]) / len, (Y[s.b] - Y[s.a]) / len];
    const bend = (at - (count - 1) / 2) * 44 * (s.a < s.b ? 1 : -1);
    const cx = (X[s.a] + X[s.b]) / 2 - uy * bend;
    const cy = (Y[s.a] + Y[s.b]) / 2 + ux * bend;
    const l2 = Math.hypot(X[s.b] - cx, Y[s.b] - cy) || 1;
    const [vx, vy] = [(X[s.b] - cx) / l2, (Y[s.b] - cy) / l2];
    const cut = edge(s.b, vx, vy);
    const [ex, ey] = [X[s.b] - vx * cut, Y[s.b] - vy * cut];
    const color = ink[s.kind];
    let part = `<path d="M${f1(X[s.a])} ${f1(Y[s.a])}Q${f1(cx)} ${f1(cy)} ${f1(ex)} ${f1(ey)}" fill="none" stroke="${color}" stroke-width="${s.kind ? 3 : 1.5}"${s.kind === 2 ? ' stroke-dasharray="6 4"' : ''}/>`;
    if (directed) {
      const p = (u: number, v: number) => `${f1(ex - u * vx - v * vy)},${f1(ey - u * vy + v * vx)}`;
      part += `<polygon points="${p(0, 0)} ${p(10, 5)} ${p(10, -5)}" fill="${color}"/>`;
    }
    drawn.push([s.kind, part]);
    const hw = s.label.length * 3.5 + 2;
    let [mx, my, least] = [0, 0, Infinity];
    for (const t of [0.5, 0.4, 0.6, 0.32, 0.68]) {
      const q = (p: number, c: number, e: number) =>
        (1 - t) ** 2 * p + 2 * t * (1 - t) * c + t * t * e;
      const [px, py] = [q(X[s.a], cx, ex), q(Y[s.a], cy, ey)];
      const h = hit([px - hw, py - 7, px + hw, py + 7]);
      if (h < least) [mx, my, least] = [px, py, h];
      if (!h) break;
    }
    taken.push([mx - hw, my - 7, mx + hw, my + 7]);
    labels += `<text x="${f1(mx)}" y="${f1(my + 4)}" fill="${s.kind ? color : '#5c6480'}"${s.kind ? ' font-weight="700"' : ''}>${s.label}</text>`;
  }
  drawn.sort((p, q) => p[0] - q[0]);
  for (const d of drawn) lines += d[1];

  let nodes = '';
  for (let i = 0; i < n; i++) {
    const fill = ['#fff', '#e8ecfc', '#ffcf33'][tone[i]];
    nodes += `<rect x="${f1(X[i] - half[i])}" y="${f1(Y[i] - 12)}" width="${f1(2 * half[i])}" height="24" rx="4" fill="${fill}" stroke="${tone[i] === 1 ? '#2340c8' : '#3a4260'}" stroke-width="1.5"/>`;
    nodes += `<text x="${f1(X[i])}" y="${f1(Y[i] + 4)}" fill="#141a33">${escapeXml(text[i])}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle"><rect width="${W}" height="${H}" fill="#fff"/>${lines}<g stroke="#fff" stroke-width="4" paint-order="stroke">${labels}</g>${nodes}</svg>`;
}
