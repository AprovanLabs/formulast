import { check, f } from 'formulast';

export const MAX = 1e9;
export const UNITS = 'Use the same length unit throughout.';

export const length = (label: string, help?: string) =>
  f.number({ label, help, min: 1e-6, max: MAX });
export const maybeLength = (label: string, help?: string) => f.optional(length(label, help));
export const coord = (label: string, help?: string) =>
  f.number({ label, help, min: -MAX, max: MAX });
export const out = (label: string, help?: string) => f.number({ label, help });
export const angle = (label: string, help?: string) =>
  f.number({ label, help, unit: '°', decimals: 2 });

/** Requires an optional dimension for the chosen shape. */
export function need(v: number | null, field: string, what: string): number {
  check(v !== null, `Enter the ${what}.`, field);
  return v;
}

export const clean = (x: number, scale = 1) => (Math.abs(x) <= 1e-12 * Math.abs(scale) ? 0 : x);

/** Angle in degrees within [0, 360). */
export function bearing(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  const d = (Math.atan2(y, x) * 180) / Math.PI;
  const r = d < 0 ? d + 360 : d;
  return r >= 360 ? 0 : r;
}

export const show = (x: number) => String(Number(x.toPrecision(6)));
export const tuple = (xs: number[]) => `(${xs.map(show).join(', ')})`;

/** Perimeter of an ellipse by the arithmetic–geometric mean. */
export function ellipsePerimeter(a: number, b: number): number {
  let x = Math.max(a, b);
  let y = Math.min(a, b);
  let sum = (x * x - y * y) / 2;
  let pow = 1;
  for (let i = 0; i < 40 && Math.abs(x - y) > 1e-15 * x; i++) {
    const c = (x - y) / 2;
    [x, y] = [(x + y) / 2, Math.sqrt(x * y)];
    sum += pow * c * c;
    pow *= 2;
  }
  return ((2 * Math.PI) / x) * (Math.max(a, b) ** 2 - sum);
}
