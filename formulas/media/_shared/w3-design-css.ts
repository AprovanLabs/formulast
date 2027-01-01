import { refuse, round } from 'formulast';

/** Red, green, and blue from 0 to 255. */
export type Rgb = [number, number, number];

/** Reads `#rgb` or `#rrggbb`, with or without the hash. */
export function readHex(text: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
  return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

export const hexOf = (c: Rgb) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** sRGB channel from 0–255 to linear light. */
export function linear(v: number) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2 relative luminance. */
export const luminance = (c: Rgb) =>
  0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);

/** WCAG 2 contrast ratio between two luminances. */
export const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** A safe piece of a CSS custom property name. */
export function cssName(text: string, field: string): string {
  const name = text
    .trim()
    .replace(/^-+/, '')
    .replace(/[\s_]+/g, '-')
    .toLowerCase();
  if (!/^[a-z][a-z0-9-]*$/.test(name))
    refuse('Use letters, digits, and dashes, starting with a letter, such as brand-blue.', field);
  return name;
}

/** A number for CSS: rounded, without trailing zeros or an exponent. */
export const num = (v: number, places = 4) => String(round(v, places));

/** A `:root` block of custom properties. */
export const rootBlock = (lines: string[]) =>
  `:root {\n${lines.map((l) => `  ${l}`).join('\n')}\n}\n`;

/** The part of a definition that shows only some outputs, for splitting results in a view. */
export function only<S extends { outputs: Record<string, unknown>; chart?: unknown }>(
  spec: S,
  keys: string[],
  chart = false,
): S {
  const outputs: Record<string, unknown> = {};
  for (const k of keys) if (spec.outputs[k]) outputs[k] = spec.outputs[k];
  return { ...spec, outputs, ...(chart ? {} : { chart: undefined, moreCharts: undefined }) };
}
