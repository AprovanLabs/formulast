// Helpers shared by the tile layout, room area sketch, and room layout widgets.
import { type Change, type Conditions, type Field, f, formatNumber, round } from 'formulast';
import type { Rect } from 'formulast/lib/layout';
import { FOOT, INCH, measure } from 'formulast/lib/units';

export { FOOT, INCH };

export type System = 'metric' | 'us';
export type Pair = readonly [metric: string, us: string];

export const unitsInput = (metric: string, us: string) =>
  f.choice({
    label: 'Units',
    options: { metric: `Metric (${metric})`, us: `US (${us})` },
    default: 'metric',
  });

/** A length or area input that follows `units`. */
export function size(
  label: string,
  [m, u]: Pair,
  min: number,
  max: number,
  o: {
    default?: number;
    help?: string;
    advanced?: boolean;
    us?: Change<number>;
    when?: Conditions;
  } = {},
): Field<number> {
  const { when, ...rest } = o;
  const field = measure(label, m, u, { min, max, ...rest });
  return when ? { spec: { ...field.spec, when } } : field;
}

/** A length or area output that follows `units`. */
export const out = (label: string, [m, u]: Pair, decimals = 2, help?: string) =>
  measure(label, m, u, { decimals, help });

export const unitIn = (s: System, [m, u]: Pair) => (s === 'us' ? u : m);

const MM: Record<string, number> = { cm: 10, m: 1000, in: INCH * 1000, ft: FOOT * 1000 };

/**
 * How far apart, in `unit`, two edges may be and still count as one. It is at least 0.5 mm
 * and widens to absorb lengths rounded by hand: to 5 mm for rooms, where three lengths each
 * rounded to 0.01 ft can miss by 0.015 ft, and to 1.5 mm for tiles, where a length rounded
 * to 0.1 in misses by up to 0.05 in. The widening stays within 1% of `scale` when given.
 */
export function tolerance(unit: string, scale = Infinity): number {
  const mm = MM[unit];
  const hand = mm > 100 ? 5 : 1.5;
  return Math.max(0.5, Math.min(hand, scale * mm * 0.01)) / mm;
}

export type Side = 'top' | 'right' | 'bottom' | 'left';
/** Sides clockwise from the top. */
export const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
export const SIDE_NAMES = { top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' } as const;
export const flat = (s: Side) => s === 'top' || s === 'bottom';

export const corners = (r: Rect): [number, number][] => [
  [r.x, r.y],
  [r.x + r.w, r.y],
  [r.x + r.w, r.y + r.h],
  [r.x, r.y + r.h],
];

/** A rectangle with its edges moved by `X` and `Y`. */
export function moved(r: Rect, X: (v: number) => number, Y: (v: number) => number): Rect {
  const [x, y] = [X(r.x), Y(r.y)];
  return { x, y, w: X(r.x + r.w) - x, h: Y(r.y + r.h) - y };
}

/** Snappers for the x and y edges of some rectangles. */
export const snappers = (rs: Rect[], tol: number, W?: number, H?: number) =>
  [
    snapper(
      rs.flatMap((r) => [r.x, r.x + r.w]),
      tol,
      W === undefined ? [] : [0, W],
    ),
    snapper(
      rs.flatMap((r) => [r.y, r.y + r.h]),
      tol,
      H === undefined ? [] : [0, H],
    ),
  ] as const;

/** Moves each coordinate onto one shared by all those within `tol` of it. Fixed ones win. */
export function snapper(vs: number[], tol: number, fixed: number[] = []): (v: number) => number {
  const to = new Map<number, number>();
  let at = -Infinity;
  for (const v of vs.slice().sort((a, b) => a - b)) {
    const pin = fixed.find((p) => Math.abs(v - p) <= tol);
    if (pin !== undefined) {
      to.set(v, pin);
      at = pin;
      continue;
    }
    if (v - at > tol) at = v;
    to.set(v, at);
  }
  return (v) => to.get(v) ?? v;
}

/** Drops floating-point dust. */
export const tidy = (x: number) => (Math.abs(x) < 1e-9 ? 0 : Number(x.toPrecision(12)));

/** A short number for sentences and drawings. */
export const num = (x: number, places = 2) => formatNumber(round(x, places));

/** Names made distinct and never blank, in the order given. */
export function distinct(names: readonly string[], noun: string): string[] {
  const taken = new Set<string>();
  return names.map((raw, i) => {
    const base = raw.trim().replace(/\s+/g, ' ') || `${noun} ${i + 1}`;
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    taken.add(name.toLowerCase());
    return name;
  });
}

export const esc = (t: string) =>
  t
    // biome-ignore lint/suspicious/noControlCharactersInRegex: XML forbids these characters
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const px = (v: number) => String(Math.round(v * 10) / 10);

export const INK = '#141a33';
export const SOFT = '#5c6480';
export const BAD = '#b3261e';

/** A standalone drawing on white. */
export const svgDoc = (w: number, h: number, title: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${px(w)}" height="${px(h)}" viewBox="0 0 ${px(w)} ${px(h)}" font-family="sans-serif"><title>${esc(title)}</title><rect width="${px(w)}" height="${px(h)}" fill="#ffffff"/>${body}</svg>`;

export const svgText = (
  x: number,
  y: number,
  t: string,
  size = 13,
  fill = INK,
  anchor = 'middle',
) =>
  `<text x="${px(x)}" y="${px(y)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${esc(t)}</text>`;

/** Text cut to fit a width in pixels, or empty when too little fits. */
export function fit(t: string, width: number, size = 13): string {
  const n = Math.floor(width / (size * 0.56));
  if (t.length <= n) return t;
  return n < 4 ? '' : `${t.slice(0, n - 1).trimEnd()}…`;
}

/** Overall width and depth written outside a frame at (m, m). */
export const svgDims = (m: number, W: number, H: number, w: number, h: number, unit: string) =>
  `${svgText(m + W / 2, m - 13, `${num(w)} ${unit}`)}<g transform="rotate(-90 21 ${px(m + H / 2)})">${svgText(21, m + H / 2, `${num(h)} ${unit}`)}</g>`;
