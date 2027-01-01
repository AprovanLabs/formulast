// Helpers shared by the tile layout, room area sketch, and room layout widgets.
import { type Change, type Conditions, type Field, f, formatNumber, round } from 'formulast';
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
