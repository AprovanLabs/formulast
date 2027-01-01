// One drawing of the layout, rendered as SVG text and by the view.

export interface Piece {
  stock: number;
  part: string;
  x: number;
  y: number | null;
  length: number;
  width: number | null;
}
export interface Shape {
  t: 'rect' | 'text';
  x: number;
  y: number;
  w?: number;
  h?: number;
  fill: string;
  stroke?: string;
  text?: string;
  size?: number;
  anchor?: 'start' | 'middle';
  bold?: boolean;
  turn?: boolean;
  tip?: string;
}
export interface Panel {
  title: string;
  stock: number;
  w: number;
  h: number;
  shapes: Shape[];
}

const INK = '#141a33';
const MUTED = '#5c6480';
const FILLS = [
  '#dfe5fb',
  '#fde3d3',
  '#d5eee6',
  '#fff0bf',
  '#eadff5',
  '#e4e7ee',
  '#f8dbe4',
  '#e3edcf',
];

/** Shows a size in full when it has a short decimal form, and to thousandths otherwise. */
export const num = (v: number) => {
  const full = Math.round(v * 1e6) / 1e6;
  return String(Math.abs(full - v) < 1e-7 ? full : Math.round(v * 1000) / 1000);
};
const r1 = (v: number) => Math.round(v * 10) / 10;
const fitText = (s: string, room: number, size: number) => {
  const n = Math.floor(room / (size * 0.58));
  if (n >= s.length) return s;
  return n >= 4
    ? `${Array.from(s)
        .slice(0, n - 1)
        .join('')}…`
    : '';
};

export function panels(
  pieces: Piece[],
  L: number,
  W: number | null,
  unit: string,
  width = 640,
): Panel[] {
  const by: Piece[][] = [];
  const tint = new Map<string, string>();
  for (const p of pieces) {
    by[p.stock - 1] ??= [];
    by[p.stock - 1].push(p);
    if (!tint.has(p.part)) tint.set(p.part, FILLS[tint.size % FILLS.length]);
  }
  const sig = (ps: Piece[]) =>
    ps.map((p) => `${p.part}|${p.x}|${p.y}|${p.length}|${p.width}`).join(';');
  const out: Panel[] = [];
  const noun = W === null ? 'Board' : 'Sheet';
  for (let i = 0; i < by.length; ) {
    let j = i + 1;
    const s0 = sig(by[i]);
    while (j < by.length && sig(by[j]) === s0) j++;
    const ps = by[i];
    const usedArea = ps.reduce((t, p) => t + p.length * (p.width ?? 1), 0);
    const pct = Math.round((100 * usedArea) / (L * (W ?? 1)));
    const name = j - i > 1 ? `${noun}s ${i + 1}–${j} (${j - i} alike)` : `${noun} ${i + 1}`;
    const title = `${name} · ${pct}% used`;
    const k = W === null ? width / L : Math.min(width / L, 520 / W);
    const bw = L * k;
    const bh = W === null ? 44 : Math.max(W * k, 8);
    const ky = W === null ? bh : k;
    const shapes: Shape[] = [
      { t: 'rect', x: 0, y: 0, w: r1(bw), h: r1(bh), fill: '#f1efe6', stroke: '#b9b7ad' },
    ];
    for (const p of ps) {
      const [x, y, w, h] = [p.x * k, (p.y ?? 0) * ky, p.length * k, (p.width ?? 1) * ky];
      const dims = W === null ? num(p.length) : `${num(p.length)} × ${num(p.width!)}`;
      shapes.push({
        t: 'rect',
        x: r1(x),
        y: r1(y),
        w: r1(Math.max(w, 0.5)),
        h: r1(Math.max(h, 0.5)),
        fill: tint.get(p.part)!,
        stroke: INK,
        tip: `${p.part}: ${dims} ${unit}`,
      });
      const turn = h > w * 1.4 && w < 90;
      const [along, deep] = turn ? [h, w] : [w, h];
      const room = (along - 6) / (Math.max(p.part.length, dims.length) * 0.58);
      const size = Math.max(9.5, Math.min(13, deep / 3.2, room));
      if (deep < 12) continue;
      const label = fitText(p.part, along - 6, size);
      const showDims = dims.length * (size - 1) * 0.56 <= along - 6;
      const [cx, cy] = [x + w / 2, y + h / 2];
      const line = (text: string, off: number, bold: boolean) =>
        shapes.push({
          t: 'text',
          x: r1(turn ? cx + off : cx),
          y: r1(turn ? cy : cy + off),
          text,
          size: r1(bold ? size : size - 1),
          fill: bold ? INK : MUTED,
          anchor: 'middle',
          bold,
          turn,
        });
      const mid = size * 0.35;
      if (label && showDims && deep >= size * 2.6) {
        line(label, mid - size * 0.6, true);
        line(dims, mid + size * 0.65, false);
      } else if (label) line(label, mid, true);
      else if (showDims) line(dims, mid, false);
    }
    out.push({ title, stock: i + 1, w: r1(bw), h: r1(bh), shapes });
    i = j;
  }
  return out;
}

const esc = (s: string) =>
  Array.from(s, (c) => {
    // XML forbids control characters and unpaired surrogates.
    const n = c.codePointAt(0)!;
    return n < 32 || (n >= 0xd800 && n < 0xe000) || n === 0xfffe || n === 0xffff ? ' ' : c;
  })
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function svg(ps: Panel[], limit = 50000): string {
  const W = Math.max(320, ...ps.map((p) => p.w)) + 20;
  let y = 10;
  let body = '';
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    let g = `<text x="10" y="${r1(y + 14)}" font-size="14" font-weight="600" fill="${INK}">${esc(p.title)}</text><g transform="translate(10 ${r1(y + 24)})">`;
    for (const s of p.shapes) {
      if (s.t === 'rect')
        g += `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.fill}" stroke="${s.stroke}"/>`;
      else
        g += `<text x="${s.x}" y="${s.y}" font-size="${s.size}" fill="${s.fill}" text-anchor="middle"${s.bold ? ' font-weight="600"' : ''}${s.turn ? ` transform="rotate(-90 ${s.x} ${s.y})"` : ''}>${esc(s.text!)}</text>`;
    }
    g += '</g>';
    if (body.length + g.length > limit - 400) {
      body += `<text x="10" y="${r1(y + 14)}" font-size="13" fill="${MUTED}">${ps.length - i} more layouts are listed in the placements.</text>`;
      y += 24;
      break;
    }
    body += g;
    y += p.h + 44;
  }
  const H = Math.ceil(y);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(W)}" height="${H}" viewBox="0 0 ${Math.ceil(W)} ${H}" font-family="sans-serif"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`;
}
