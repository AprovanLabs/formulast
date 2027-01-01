import { clamp, refuse, round } from 'formulast';

export type V3 = [number, number, number];

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const enc = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function toOklab(rgb: V3): V3 {
  const [r, g, b] = rgb.map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklabLinear([L, a, b]: V3): V3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export const hue = (h: number) => ((h % 360) + 360) % 360;
const lchToLab = ([L, C, H]: V3): V3 => [
  L,
  C * Math.cos((H * Math.PI) / 180),
  C * Math.sin((H * Math.PI) / 180),
];
export function labToLch([L, a, b]: V3): V3 {
  const C = Math.hypot(a, b);
  return [L, C, C < 0.0002 ? 0 : hue((Math.atan2(b, a) * 180) / Math.PI)];
}

const inGamut = (v: V3) => v.every((c) => c >= -0.0005 && c <= 1.0005);
const encode = (v: V3) => v.map((c) => enc(clamp(c, 0, 1))) as V3;

/** Brings a color into sRGB by lowering chroma at constant lightness and hue. */
export function fromOklch([L, C, H]: V3) {
  const l = clamp(L, 0, 1);
  const at = (c: number) => fromOklabLinear(lchToLab([l, c, H]));
  if (inGamut(at(C))) return { rgb: encode(at(C)), clipped: false };
  let lo = 0;
  let hi = C;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(at(mid))) lo = mid;
    else hi = mid;
  }
  return { rgb: encode(at(lo)), clipped: true };
}

export function toHsv([r, g, b]: V3): { h: number; s: number; v: number; l: number; sl: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 1e-9)
    h = hue(60 * (max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4));
  const l = (max + min) / 2;
  return {
    h,
    s: max > 0 ? d / max : 0,
    v: max,
    l,
    sl: d > 1e-9 ? d / (1 - Math.abs(2 * l - 1)) : 0,
  };
}

function fromHue(h: number, c: number, m: number): V3 {
  const x = hue(h) / 60;
  const y = c * (1 - Math.abs((x % 2) - 1));
  const t = [
    [c, y, 0],
    [y, c, 0],
    [0, c, y],
    [0, y, c],
    [y, 0, c],
    [c, 0, y],
  ][Math.floor(x) % 6];
  return t.map((v) => v + m) as V3;
}
export const fromHsl = (h: number, s: number, l: number) => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  return fromHue(h, c, l - c / 2);
};
export const fromHsv = (h: number, s: number, v: number) => fromHue(h, s * v, v - s * v);

export const hex = (rgb: V3) =>
  `#${rgb
    .map((c) =>
      Math.round(clamp(c, 0, 1) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
export const num = (v: number, p: number) => String(round(v, p));

const HELP =
  'Enter a color such as #3b82f6, rgb(59 130 246), hsl(217 91% 60%), or oklch(62% 0.19 260).';

export function parse(text: string): { rgb: V3; clipped: boolean } {
  const t = text.trim().toLowerCase();
  const hx = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(t);
  if (hx) {
    const s = hx[1].length === 3 ? hx[1].replace(/./g, '$&$&') : hx[1];
    return {
      rgb: [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as V3,
      clipped: false,
    };
  }
  const m = /^(rgba?|hsla?|hsva?|hsb|oklch|oklab|cmyk)\s*\(?\s*([^()]*?)\s*\)?$/.exec(t);
  if (!m) refuse(HELP, 'color');
  const kind = m[1].replace(/^(rgb|hsl|hsv)a$/, '$1').replace('hsb', 'hsv');
  const parts = m[2]
    .split('/')[0]
    .trim()
    .split(/[\s,]+/);
  const want = kind === 'cmyk' ? 4 : 3;
  if (parts.length === want + 1 && kind !== 'cmyk') parts.pop();
  if (parts.length !== want) refuse(HELP, 'color');
  const vals = parts.map((p) => {
    const q = /^([+-]?(?:\d+\.?\d*|\.\d+))(%|deg)?$/.exec(p);
    if (!q || Math.abs(+q[1]) > 1e5) refuse(HELP, 'color');
    return { v: +q[1], pct: q[2] === '%' };
  });
  const frac = (i: number, full = 1) => (vals[i].pct ? (vals[i].v / 100) * full : vals[i].v);
  const unit = (i: number) => clamp(vals[i].v / 100, 0, 1);
  const ok = (rgb: V3) => ({ rgb, clipped: false });
  switch (kind) {
    case 'rgb':
      return ok([0, 1, 2].map((i) => clamp(frac(i, 255) / 255, 0, 1)) as V3);
    case 'hsl':
      return ok(fromHsl(vals[0].v, unit(1), unit(2)));
    case 'hsv':
      return ok(fromHsv(vals[0].v, unit(1), unit(2)));
    case 'cmyk':
      return ok([0, 1, 2].map((i) => (1 - unit(i)) * (1 - unit(3))) as V3);
    case 'oklch':
      return fromOklch([frac(0), clamp(frac(1, 0.4), 0, 1), vals[2].v]);
    default:
      return fromOklch(labToLch([frac(0), clamp(frac(1, 0.4), -1, 1), clamp(frac(2, 0.4), -1, 1)]));
  }
}
