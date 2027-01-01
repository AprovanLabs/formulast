import { check, f, gcd } from 'formulast';
import { clean, MAX, show } from './geo';

export const maybe = (label: string, help?: string) => f.optional(f.number({ label, help }));
export const maybeText = (label: string, help?: string) => f.optional(f.text({ label, help }));
export const optCoord = (
  label: string,
  when?: Record<string, string | string[] | boolean>,
  help?: string,
) => f.optional(f.number({ label, help, min: -MAX, max: MAX, when }));

/** Writes a sum such as "2x - 3y + 4". An empty name is a constant. */
export function linear(terms: [number, string][]): string {
  let s = '';
  for (const [c, name] of terms) {
    const m = show(Math.abs(c));
    if (m === '0') continue;
    const body = name ? (m === '1' ? name : m + name) : m;
    if (!s) s = (c < 0 ? '-' : '') + body;
    else s += (c < 0 ? ' - ' : ' + ') + body;
  }
  return s || '0';
}

/** "x - 3", "x + 3", or "x" for the shifted variable. */
export function shifted(name: string, c: number) {
  const m = show(Math.abs(c));
  return m === '0' ? name : `${name} ${c > 0 ? '-' : '+'} ${m}`;
}

/** Scales coefficients to small whole numbers when they allow it, leading one positive. */
export function tidy(cs: number[]): number[] {
  const lead = cs.find((c) => c !== 0) ?? 1;
  const sign = lead < 0 ? -1 : 1;
  const v = cs.map((c) => c * sign || 0);
  for (let k = 1; k <= 1000; k++) {
    const w = v.map((c) => c * k);
    if (w.some((c) => Math.abs(c) > 1e12)) break;
    if (w.every((c) => Math.abs(c - Math.round(c)) <= 1e-9 * Math.max(1, Math.abs(c)))) {
      const r = w.map(Math.round);
      const g = r.reduce((a, c) => gcd(a, c), 0) || 1;
      return r.map((c) => c / g || 0);
    }
  }
  return v.map((c) => c / Math.abs(lead));
}

/** A simple fraction for x when one exists, else a decimal. */
export function ratio(x: number): string {
  for (let d = 1; d <= 100; d++) {
    const n = Math.round(x * d);
    if (Math.abs(x * d - n) <= 1e-9 * Math.max(1, Math.abs(n)) && Math.abs(n) < 1e9)
      return d === 1 ? String(n) : `${n}/${d}`;
  }
  return show(x);
}

/** Cosine and sine of an angle in degrees, exact at multiples of 90. */
export function cosSin(deg: number): [number, number] {
  const t = ((deg % 360) + 360) % 360;
  if (t % 90 === 0)
    return (
      [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as [number, number][]
    )[t / 90];
  const r = (t * Math.PI) / 180;
  return [Math.cos(r), Math.sin(r)];
}

export type V3 = [number, number, number];
export const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const along = (a: V3, d: V3, t: number): V3 => [
  a[0] + d[0] * t,
  a[1] + d[1] * t,
  a[2] + d[2] * t,
];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const tidyV = (a: number[], s: number) => a.map((x) => clean(x, s) || 0);

/** Reads "x, y, z". */
export function readV3(text: string, field: string): V3 {
  const parts = text
    .replace(/[()[\]<>]/g, ' ')
    .replace(/−/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean);
  const v = parts.map((p) => (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(p) ? Number(p) : NaN));
  check(
    v.length === 3 && v.every((x) => Number.isFinite(x)),
    'Enter three numbers, such as 1, 2, 3.',
    field,
  );
  check(
    v.every((x) => Math.abs(x) <= MAX),
    'Keep each coordinate within ±1,000,000,000.',
    field,
  );
  return v as V3;
}
