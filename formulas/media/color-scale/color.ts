import { clamp, refuse } from 'formulast';
import { linear, num, type Rgb, readHex } from '../_shared/w3-design-css';

export type V3 = [number, number, number];

/** Oklab of linear sRGB, after Björn Ottosson. */
export function toLab([r, g, b]: V3): V3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function fromLab([L, a, b]: V3): V3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export const wrap = (h: number) => ((h % 360) + 360) % 360;

/** Below this chroma a color counts as gray and has no hue. */
export const GRAY = 0.0005;

export function toLch([L, a, b]: V3): V3 {
  const C = Math.hypot(a, b);
  return C < GRAY ? [L, 0, 0] : [L, C, wrap((Math.atan2(b, a) * 180) / Math.PI)];
}

const lchLinear = (L: number, C: number, h: number) => {
  const t = (h * Math.PI) / 180;
  return fromLab([L, C * Math.cos(t), C * Math.sin(t)]);
};

const EPS = 1e-4;
const fits = (v: V3) => v.every((c) => c >= -EPS && c <= 1 + EPS);

/** The most chroma up to `C` that sRGB can show at this lightness and hue. */
export function fitChroma(L: number, C: number, h: number): number {
  if (C <= 0 || L <= 0 || L >= 1) return 0;
  if (fits(lchLinear(L, C, h))) return C;
  let [lo, hi] = [0, C];
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fits(lchLinear(L, mid, h))) lo = mid;
    else hi = mid;
  }
  return lo;
}

const encode = (c: number) => {
  const v = clamp(c, 0, 1);
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
};
export const toRgb = ([L, C, h]: V3): Rgb => lchLinear(L, C, h).map(encode) as Rgb;
export const labOf = (c: Rgb): V3 => toLab(c.map(linear) as V3);
export const lchOf = (c: Rgb): V3 => toLch(labOf(c));

export const oklch = ([L, C, h]: V3) => {
  const c = num(C, 4);
  const hue = c === '0' ? '0' : num(wrap(Math.round(h * 100) / 100), 2);
  return `oklch(${num(clamp(L, 0, 1) * 100, 2)}% ${c} ${hue})`;
};

const HELP = 'Enter a color such as #3b6fd8, rgb(59 111 216), or oklch(56% 0.17 262).';
const NUM = /^([+-]?(?:\d+\.?\d*|\.\d+))(%|deg)?$/;

/** Reads an opaque color. Out-of-range OKLCH colors lose chroma until sRGB can show them. */
export function parseColor(text: string, field: string): { rgb: Rgb; lch: V3 } {
  const hex = readHex(text);
  if (hex) return { rgb: hex, lch: lchOf(hex) };
  const m = /^(rgb|oklch)\(\s*([^()]*?)\s*\)$/i.exec(text.trim());
  if (!m) refuse(HELP, field);
  const kind = m[1].toLowerCase();
  const parts = m[2].split(/\s*,\s*|\s+/);
  if (parts.length !== 3) refuse(HELP, field);
  const v = parts.map((p, i) => {
    const q = NUM.exec(p.toLowerCase());
    if (!q || Math.abs(+q[1]) > 1e5) refuse(HELP, field);
    const isHue = kind === 'oklch' && i === 2;
    if ((q[2] === 'deg' && !isHue) || (q[2] === '%' && isHue)) refuse(HELP, field);
    return { n: +q[1], pct: q[2] === '%' };
  });
  if (kind === 'rgb') {
    const rgb = v.map(({ n, pct }) => Math.round(clamp(pct ? (n / 100) * 255 : n, 0, 255))) as Rgb;
    return { rgb, lch: lchOf(rgb) };
  }
  const L = clamp(v[0].pct ? v[0].n / 100 : v[0].n, 0, 1);
  const C = clamp(v[1].pct ? (v[1].n / 100) * 0.4 : v[1].n, 0, 0.4);
  const h = wrap(v[2].n);
  const c = fitChroma(L, C, h);
  const lch: V3 = c < GRAY ? [L, 0, 0] : [L, c, h];
  return { rgb: toRgb(lch), lch };
}

/** Names for n steps, lightest first. */
export function stepNames(n: number, style: 'hundreds' | 'plain'): string[] {
  if (style === 'plain') return Array.from({ length: n }, (_, i) => String(i + 1));
  if (n === 11) return ['50', ...Array.from({ length: 9 }, (_, i) => `${(i + 1) * 100}`), '950'];
  if (n === 10) return ['50', ...Array.from({ length: 9 }, (_, i) => `${(i + 1) * 100}`)];
  return Array.from({ length: n }, (_, i) => `${(i + 1) * 100}`);
}

/**
 * Lightness of each step from `top` down to `bottom`. With an anchor, the nearest step takes
 * that lightness exactly and each side is spaced evenly.
 */
export function ladder(n: number, top: number, bottom: number, anchor?: number) {
  const even = Array.from({ length: n }, (_, i) => top + ((bottom - top) * i) / (n - 1));
  if (anchor === undefined) return { levels: even, at: -1 };
  const at = clamp(Math.round(((top - anchor) / (top - bottom)) * (n - 1)), 0, n - 1);
  const levels = even.map((_, i) =>
    i < at
      ? top + ((anchor - top) * i) / at
      : i === at
        ? anchor
        : anchor + ((bottom - anchor) * (i - at)) / (n - 1 - at),
  );
  return { levels, at };
}

/** Signed distance from the anchor lightness toward white (1) or black (−1). */
export function away(L: number, L0: number) {
  if (L >= L0) return L0 >= 1 ? 0 : (L - L0) / (1 - L0);
  return L0 <= 0 ? 0 : -(L0 - L) / L0;
}

/** Share of the peak chroma kept at signed distance d. */
export const taper = (d: number) => (d >= 0 ? 1 - d ** 3 : (1 - d * d) ** 2);

export const grade = (r: number) =>
  r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large' : 'Fail';

/** A contrast ratio cut, never rounded up, so 4.499 doesn't read as 4.50. */
export const ratioText = (r: number) => `${(Math.floor(r * 100 + 1e-9) / 100).toFixed(2)}:1`;
