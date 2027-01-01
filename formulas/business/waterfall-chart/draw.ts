import { currencySign, formatNumber } from 'formulast';
import type { Bar } from 'formulast/lib/layout';

const [RISE, FALL, TOTAL] = ['#1f8a70', '#e0662a', '#2340c8'];
const [INK, MUTED] = ['#141a33', '#5c6480'];

const n = (v: number) => String(Math.round(v * 10) / 10 || 0);

function esc(t: string): string {
  let out = '';
  for (const ch of t) {
    const c = ch.codePointAt(0)!;
    if (ch === '&') out += '&amp;';
    else if (ch === '<') out += '&lt;';
    else if (ch === '>') out += '&gt;';
    else if (ch === '"') out += '&quot;';
    else if (c === 9 || c === 10 || c === 13) out += ' ';
    else if (c >= 32 && !(c >= 0xd800 && c <= 0xdfff) && c !== 0xfffe && c !== 0xffff) out += ch;
  }
  return out;
}

const clip = (t: string, most: number) => {
  const c = [...t.replace(/\s+/g, ' ')];
  return c.length > most
    ? `${c
        .slice(0, most - 1)
        .join('')
        .trimEnd()}…`
    : c.join('');
};

function ticks(lo: number, hi: number): number[] {
  if (hi - lo <= Math.max(Math.abs(lo), Math.abs(hi)) * 1e-9) hi = lo + 1;
  const raw = (hi - lo) / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * (1 - 1e-9))!;
  const out: number[] = [];
  for (let i = Math.floor(lo / step + 1e-9); i <= Math.ceil(hi / step - 1e-9); i++)
    out.push(Number((i * step).toPrecision(12)) || 0);
  return out;
}

function short(v: number, sign: string) {
  const a = Math.abs(v);
  const [d, u] =
    a >= 1e12
      ? [1e12, 'T']
      : a >= 1e9
        ? [1e9, 'B']
        : a >= 1e6
          ? [1e6, 'M']
          : a >= 1e4
            ? [1e3, 'k']
            : [1, ''];
  return `${v < 0 ? '-' : ''}${sign}${formatNumber(Number((a / (d as number)).toPrecision(3)))}${u}`;
}

const text = (x: number, y: number, t: string, extra = '') =>
  `<text x="${n(x)}" y="${n(y)}"${extra ? ` ${extra}` : ''}>${esc(t)}</text>`;

/** The waterfall as a standalone SVG. `currency` is null for plain numbers. */
export function draw(names: string[], bars: Bar[], currency: string | null, title: string | null) {
  const sign = currency ? currencySign({ currency }) : '';
  const say = (v: number) => short(v, sign);
  const W = Math.max(720, Math.min(1600, 120 + bars.length * 64));
  const head = title?.trim() ? 40 : 0;
  const vals = bars.flatMap((b) => [b.from, b.to]);
  const ts = ticks(Math.min(0, ...vals), Math.max(0, ...vals));
  const [lo, hi] = [ts[0], ts[ts.length - 1]];
  const marks = ts.map(say);
  const L = 28 + 7 * Math.max(...marks.map((m) => m.length));
  const R = W - 16;
  const band = (R - L) / bars.length;
  const longest = Math.min(18, Math.max(...names.map((s) => s.length)));
  const slant = longest * 7 > band - 4;
  const T = head + 36;
  const B = T + 300;
  const foot = B + (slant ? 30 + longest * 5 : 34);
  const H = foot + 30;
  const y = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T);
  const x = (i: number) => L + band * (i + 0.5);
  const w = Math.min(64, band * 0.68);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="${INK}">`,
    `<title>${esc(title?.trim() || 'Waterfall chart')}</title>`,
    `<rect width="${W}" height="${H}" fill="#ffffff"/>`,
  ];
  if (head) out.push(text(16, 30, clip(title!.trim(), 64), 'font-size="18" font-weight="600"'));
  ts.forEach((t, i) => {
    out.push(
      `<line x1="${L}" x2="${R}" y1="${n(y(t))}" y2="${n(y(t))}" stroke="${t === 0 ? '#a3a6b5' : '#e9e8e2'}"/>`,
      text(L - 8, y(t) + 4, marks[i], `text-anchor="end" fill="${MUTED}"`),
    );
  });
  const every = Math.max(1, Math.ceil(14 / band));
  bars.forEach((b, i) => {
    const d = b.to - b.from;
    const c = b.total ? TOTAL : d >= 0 ? RISE : FALL;
    const top = y(Math.max(b.from, b.to));
    const h = Math.max(1.5, Math.abs(y(b.from) - y(b.to)));
    const tag = b.total ? say(b.to) : `${d >= 0 ? '+' : ''}${say(d)}`;
    if (i > 0) {
      const at = n(y(bars[i - 1].to));
      out.push(
        `<line x1="${n(x(i - 1) + w / 2)}" x2="${n(x(i) - w / 2)}" y1="${at}" y2="${at}" stroke="#a3a6b5" stroke-dasharray="3 3"/>`,
      );
    }
    const tip = `${clip(names[i], 60)}: ${tag}${b.total ? '' : `, total ${say(b.to)}`}`;
    out.push(
      `<rect x="${n(x(i) - w / 2)}" y="${n(top)}" width="${n(w)}" height="${n(h)}" rx="${n(Math.min(3, w / 4))}" fill="${c}"><title>${esc(tip)}</title></rect>`,
    );
    if (tag.length * 6.8 <= band) out.push(text(x(i), top - 6, tag, 'text-anchor="middle"'));
    if (i % every) return;
    out.push(
      slant
        ? text(
            0,
            4,
            clip(names[i], 18),
            `text-anchor="end" fill="${MUTED}" transform="translate(${n(x(i) + 4)} ${B + 12}) rotate(-40)"`,
          )
        : text(x(i), B + 18, names[i], `text-anchor="middle" fill="${MUTED}"`),
    );
  });
  let lx = L;
  for (const [t, c, on] of [
    ['Rise', RISE, bars.some((b) => !b.total && b.to >= b.from)],
    ['Fall', FALL, bars.some((b) => !b.total && b.to < b.from)],
    ['Total', TOTAL, true],
  ] as const) {
    if (!on) continue;
    out.push(
      `<rect x="${lx}" y="${H - 24}" width="12" height="12" rx="2" fill="${c}"/>`,
      text(lx + 18, H - 14, t),
    );
    lx += 70;
  }
  out.push('</svg>');
  return out.join('\n');
}
