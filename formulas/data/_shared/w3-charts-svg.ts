// Plain SVG writing for chart exports, and reading numbers from pasted cells.
import { f, formatNumber, refuse } from 'formulast';
import { sniff } from 'formulast/lib/csv';

export const SVG_MAX = 50_000;
export const INKS = [
  '#2340c8',
  '#e0662a',
  '#1f8a70',
  '#8a8fa3',
  '#f0b400',
  '#8c4fc4',
  '#8fa2ee',
  '#f2a98a',
];
export const INK = '#141a33';
export const MUTED = '#5c6480';
export const GRID = '#e9e8e2';
export const AXIS = '#a3a6b5';
export const ink = (i: number) => INKS[i % INKS.length];

export const svgOutput = () => f.code({ label: 'SVG export', syntax: 'svg', maxLength: SVG_MAX });
export const titleInput = () =>
  f.optional(
    f.text({
      label: 'Chart title',
      maxLength: 80,
      help: 'Written at the top of the SVG.',
      advanced: true,
    }),
  );

/** A coordinate with at most one decimal. */
export const n = (v: number) => String(Math.round(v * 10) / 10 || 0);

/** Text made safe for XML. */
export function esc(t: string): string {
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

/** Text cut to `most` characters. */
export function clip(t: string, most: number): string {
  const s = t.replace(/\s+/g, ' ').trim();
  if (s.length <= most) return s;
  const chars = [...s];
  if (chars.length <= most) return s;
  return `${chars
    .slice(0, Math.max(1, most - 1))
    .join('')
    .trimEnd()}…`;
}

/** Roughly how wide text draws. */
export function widthOf(t: string, size = 12): number {
  let w = 0;
  for (const ch of t)
    w +=
      ch.codePointAt(0)! > 0x2e7f
        ? 1
        : /[ilj.,:;|!' ]/.test(ch)
          ? 0.32
          : /[mwMW@]/.test(ch)
            ? 0.85
            : 0.58;
  return w * size;
}

/** Text cut to fit `px`. */
export function fit(t: string, px: number, size = 12): string {
  const s = clip(t, 200);
  const w = widthOf(s, size);
  if (w <= px) return s;
  let most = Math.max(1, Math.floor(([...s].length * px) / w));
  while (most > 1 && widthOf(clip(s, most), size) > px) most--;
  return clip(s, most);
}

export function text(
  x: number,
  y: number,
  t: string,
  o: {
    anchor?: 'middle' | 'end';
    size?: number;
    fill?: string;
    bold?: boolean;
    extra?: string;
  } = {},
): string {
  if (!t) return '';
  return `<text x="${n(x)}" y="${n(y)}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.size ? ` font-size="${o.size}"` : ''}${o.fill ? ` fill="${o.fill}"` : ''}${o.bold ? ' font-weight="600"' : ''}${o.extra ? ` ${o.extra}` : ''}>${esc(t)}</text>`;
}

export const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}" fill="${fill}"${extra ? ` ${extra}` : ''}/>`;

export const line = (x1: number, y1: number, x2: number, y2: number, stroke = GRID, extra = '') =>
  `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}"${extra ? ` ${extra}` : ''}/>`;

/** A white edge that keeps text readable over shapes. */
export const HALO =
  'stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"';

/** Room a title takes at the top. */
export const headroom = (title: string | null) => (title?.trim() ? 40 : 0);

/** A complete SVG on white. */
export function svg(w: number, h: number, body: string[], title: string | null, name: string) {
  const t = title?.trim() ?? '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="${INK}">\n<title>${esc(t || name)}</title>\n${rect(0, 0, w, h, '#ffffff')}\n${t ? `${text(16, 30, fit(t, w - 32, 18), { size: 18, bold: true })}\n` : ''}${body.filter(Boolean).join('\n')}\n</svg>`;
}

/** Draws with tooltips, and without them when the drawing would be too long. */
export function bounded(draw: (tip: (t: string) => string) => string): string {
  const full = draw((t) => `<title>${esc(clip(t, 60))}</title>`);
  return full.length <= SVG_MAX ? full : draw(() => '');
}

/** An element that may carry a tooltip. */
export const tipped = (el: string, tip: string) =>
  tip ? `${el.slice(0, -2)}>${tip}</${el.slice(1, el.indexOf(' '))}>` : el;

/** A short number for charts: 12.3k, 4.5M. */
export function short(v: number): string {
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a >= 1e15 || a < 1e-4) return v.toExponential(1).replace('.0e', 'e').replace('e+', 'e');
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
  return formatNumber(Number((v / (d as number)).toPrecision(3))) + u;
}

/** Round tick values covering a range. */
export function ticks(lo: number, hi: number, about = 5): number[] {
  if (hi - lo <= Math.max(Math.abs(lo), Math.abs(hi)) * 1e-9) {
    const pad = Math.abs(lo) > 0 ? Math.abs(lo) * 0.1 : 1;
    [lo, hi] = [lo - pad, hi + pad];
  }
  const raw = (hi - lo) / about;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * (1 - 1e-9))!;
  const a = Math.floor(lo / step + 1e-9);
  const b = Math.ceil(hi / step - 1e-9);
  const out: number[] = [];
  for (let i = a; i <= b && out.length < 40; i++) out.push(Number((i * step).toPrecision(12)) || 0);
  return out;
}

/** Powers of ten covering a positive range. */
export function decades(lo: number, hi: number): number[] {
  const a = Math.floor(Math.log10(lo) + 1e-9);
  const b = Math.max(a + 1, Math.ceil(Math.log10(hi) - 1e-9));
  const every = Math.ceil((b - a) / 6);
  const out: number[] = [];
  for (let e = a; e < b + every; e += every) out.push(Number(`1e${e}`));
  return out;
}

/** Tick labels, with more digits when short ones would repeat. */
export function tickLabels(ts: number[], bare = false): string[] {
  if (bare) return ts.map((t) => formatNumber(t, { grouping: false }));
  const s = ts.map(short);
  if (new Set(s).size === s.length || ts.length < 2) return s;
  const decimals = Math.max(0, Math.min(12, 1 - Math.floor(Math.log10(Math.abs(ts[1] - ts[0])))));
  return ts.map((t) => formatNumber(t, { decimals }));
}

/** Dark or white text for a fill. */
export function inkOn(fill: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(fill.slice(i, i + 2), 16) / 255;
    return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#000000' : '#ffffff';
}

/** A color mixed with white. */
export const tint = (c: string, share: number) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(255 - (255 - Number.parseInt(c.slice(i, i + 2), 16)) * share)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** Swatches with names, wrapped over rows. */
export function legend(items: [string, string][], x: number, y: number, w: number) {
  const out: string[] = [];
  let [cx, cy] = [x, y];
  for (const [name, c] of items) {
    const t = fit(name, Math.min(220, w - 20));
    const wide = widthOf(t) + 32;
    if (cx > x && cx + wide > x + w) [cx, cy] = [x, cy + 20];
    out.push(rect(cx, cy - 10, 12, 12, c, 'rx="2"'), text(cx + 18, cy, t));
    cx += wide;
  }
  return { body: out, height: items.length ? cy - y + 20 : 0 };
}

const MISSING =
  /^(?:#?n\/?a(?: n\/a)?|<na>|[-+]?nan|[-+]?1\.#(?:qnan|ind)|null|none|nil|missing|undefined|#(?:div\/0!|value!|ref!|num!|name\?|null!|error!?|calc!|getting_data)|[-‐‑‒–—―−_.?…]+)?$/i;

/** Whether a pasted cell holds nothing or a common marker for a missing value. */
export const blank = (t: string) => t === '' || MISSING.test(t.trim());

/** A cell without its sign, currency sign, and percent sign. */
function bare(t: string): [string, string] {
  let s = t.trim().replace('−', '-');
  let sign = '';
  if (s[0] === '-' || s[0] === '+') [sign, s] = [s[0], s.slice(1)];
  s = s.replace(/^[$€£¥]\s?/, '').replace(/\s?[%€]$/, '');
  if (!sign && s[0] === '-') [sign, s] = ['-', s.slice(1)];
  return [sign, s];
}

const PLAIN = /^-?\d+(\.\d+)?$/;
const NUMBER = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const COMMA_GROUPS = /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/;
const POINT_GROUPS = /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/;
const SPACE_GROUPS = /^[1-9]\d{0,2}(?:[ \u00a0\u202f]\d{3})+(?:,\d+)?$/;
const COMMA_DECIMAL = /^(?:\d+,\d+|,\d+)(?:[eE][-+]?\d+)?$/;

/** A number from a pasted cell, allowing grouped thousands, a currency sign, and %. */
export function readNumber(t: string, comma = false): number | null {
  if (t === '' || t.length > 60) return null;
  if (!comma && t.length <= 40 && PLAIN.test(t)) return Number(t) || 0;
  const [sign, body] = bare(t);
  let s = body;
  if (s.length > 40) return null;
  if (comma) {
    if (POINT_GROUPS.test(s)) s = s.replace(/\./g, '');
    else if (SPACE_GROUPS.test(s)) s = s.replace(/[ \u00a0\u202f]/g, '');
    if (COMMA_DECIMAL.test(s)) s = s.replace(',', '.');
  } else if (COMMA_GROUPS.test(s)) s = s.replace(/,/g, '');
  if (!NUMBER.test(s)) return null;
  const v = Number(sign + s);
  return Number.isFinite(v) ? v || 0 : null;
}

/**
 * The delimiter of pasted table text. A semicolon wins over commas that sit between
 * digits, since those are decimal marks.
 */
export function delimiterOf(src: string): string {
  const d = sniff(src);
  if (d !== ',') return d;
  const line = src
    .slice(0, 4000)
    .split(/\r?\n/)[0]
    .replace(/"[^"]*"/g, '');
  return line.includes(';') && !line.replace(/\d,(?=\d)/g, '').includes(',') ? ';' : d;
}

/**
 * Whether a table writes decimals with a comma. Unambiguous cells decide. Otherwise a
 * semicolon-separated file with commas in its numbers is taken to use the comma.
 */
export function decimalComma(rows: string[][], delimiter: string): boolean {
  if (delimiter === ',') return false;
  let [comma, point, either] = [0, 0, 0];
  for (const r of rows)
    for (const c of r) {
      if (c.length > 60 || !(c.includes(',') || c.includes('.'))) continue;
      const s = bare(c)[1];
      if (COMMA_DECIMAL.test(s)) {
        if (COMMA_GROUPS.test(s)) either++;
        else comma++;
      } else if (COMMA_GROUPS.test(s)) point++;
      else if (POINT_GROUPS.test(s)) {
        if (s.includes(',') || s.indexOf('.') !== s.lastIndexOf('.')) comma++;
      } else if (/^(?:\d+\.\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(s)) point++;
    }
  return comma === point ? delimiter === ';' && either > 0 : comma > point;
}

const LEAD = /^[-+−]?[$€£¥]?\s?[-+−]?[1-9]\d{0,2}$/;
const GROUP = /^\d{3}$/;
const LAST = /^\d{3}(?:\.\d+)?\s?%?$/;

/**
 * The ways to shorten a row by `extra` cells by rejoining numbers split at unquoted
 * thousands commas. At most two ways come back.
 */
function rejoined(r: string[], extra: number): string[][] {
  const ways: string[][] = [];
  // How many splits are still possible from each cell on.
  const room = new Array<number>(r.length + 1).fill(0);
  for (let i = r.length - 2; i >= 0; i--) room[i] = room[i + 1] + (LAST.test(r[i + 1]) ? 1 : 0);
  const walk = (i: number, left: number, acc: string[]) => {
    if (ways.length > 1 || room[i] < left) return;
    if (!left) {
      ways.push(acc.concat(r.slice(i)));
      return;
    }
    walk(i + 1, left, [...acc, r[i]]);
    if (!LEAD.test(r[i])) return;
    let cell = r[i];
    for (let k = 1; k <= left && i + k < r.length; k++) {
      const g = r[i + k];
      if (!LAST.test(g)) return;
      cell += `,${g}`;
      walk(i + k + 1, left - k, [...acc, cell]);
      if (!GROUP.test(g)) return;
    }
  };
  walk(0, extra, []);
  return ways;
}

/** Cells of a row without empty ones at its end. */
export function trimmed(r: string[]): string[] {
  let k = r.length;
  while (k > 0 && !r[k - 1].trim()) k--;
  return r.slice(0, k).map((c) => c.trim());
}

/** Rejoins numbers that begin with a currency sign, which can't be separate cells. */
function rejoinMoney(r: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < r.length; i++) {
    let cell = r[i];
    if (/[$€£¥]/.test(cell) && LEAD.test(cell))
      while (i + 1 < r.length && LAST.test(r[i + 1])) {
        cell += `,${r[++i]}`;
        if (!GROUP.test(r[i])) break;
      }
    out.push(cell);
  }
  return out;
}

const QUOTE_HINT = 'Put numbers with thousands commas in quotes, like "1,500".';

/**
 * Brings rows of comma-separated cells down to `width`, rejoining numbers split at
 * unquoted thousands commas when only one reading fits. `at` numbers the first row in
 * messages. With `strict`, `width` comes from a header and rows that don't fit are refused.
 */
export function fitRows(
  rows: string[][],
  width: number,
  o: { at: number; strict: boolean },
): { rows: string[][]; fixed: number } {
  let fixed = 0;
  const out = rows.map((row, i) => {
    if (row.length <= width) return row;
    const r = trimmed(row);
    const extra = r.length - width;
    if (extra <= 0) return r;
    const money = rejoinMoney(r);
    const ways =
      money.length === width ? [money] : extra <= 6 && r.length <= 66 ? rejoined(r, extra) : [];
    if (ways.length === 1) {
      fixed++;
      return ways[0];
    }
    if (!o.strict) return row;
    if (ways.length > 1)
      return refuse(
        `Row ${i + o.at} has ${r.length} cells but the header has ${width}, and its commas can be read more than one way. ${QUOTE_HINT}`,
        'data',
      );
    return refuse(
      `Row ${i + o.at} has ${r.length} cells but the header has ${width}. Put cells that contain commas in quotes, like "1,500".`,
      'data',
    );
  });
  return { rows: out, fixed };
}

/** Rejoins currency amounts split at unquoted commas, whatever the row widths. */
export function joinMoney(rows: string[][]): { rows: string[][]; fixed: number } {
  let fixed = 0;
  const out = rows.map((row) => {
    const r = row.map((c) => c.trim());
    const j = rejoinMoney(r);
    if (j.length < r.length) fixed++;
    return j;
  });
  return { rows: out, fixed };
}

/** Refuses numbers too large or too small to chart. */
export function inRange(v: number, field: string): number {
  const a = Math.abs(v);
  if (a > 1e15 || (a > 0 && a < 1e-12))
    refuse(`${v} is outside the range this chart handles (1e-12 to 1e15).`, field);
  return v;
}

/** Whether two results agree, relative to their scale. */
export const near = (a: number, b: number, scale = 0) =>
  Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), Math.abs(scale), 1e-300);

/** Whether an SVG export is whole and fits. */
export const svgOk = (s: string) =>
  s.length <= SVG_MAX && s.endsWith('</svg>') && !/<[^>]*="[^"]*(NaN|Infinity|undefined)/.test(s)
    ? true
    : `SVG is ${s.length} characters or holds a bad number`;
