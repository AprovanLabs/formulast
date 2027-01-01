import { check, clamp, f, formatNumber, refuse, round } from 'formulast';

// Units

export const unitChoice = () =>
  f.choice({
    label: 'Units',
    options: { metric: 'Metric', us: 'US' },
    default: 'metric',
  });

/** `follows` for a field whose unit changes under US units. */
export const inUs = (unit: string, more: { min?: number; max?: number } = {}) => ({
  units: { us: { unit, ...more } },
});

export const M_PER_FT = 0.3048;
export const M_PER_IN = 0.0254;

// Screens

const SHAPES = {
  wide: ['16:9', 16 / 9],
  wuxga: ['16:10', 16 / 10],
  classic: ['4:3', 4 / 3],
  ultrawide: ['21:9 (64:27)', 64 / 27],
  scope: ['2.39:1', 2.39],
  superwide: ['32:9', 32 / 9],
} as const;

export const shapeChoice = () =>
  f.choice({
    label: 'Aspect ratio',
    options: Object.fromEntries(Object.entries(SHAPES).map(([k, v]) => [k, v[0]])) as Record<
      keyof typeof SHAPES,
      string
    >,
    default: 'wide',
  });

/** Width and height of a screen with a diagonal of 1. */
export function shapeOf(shape: keyof typeof SHAPES) {
  const r = SHAPES[shape][1];
  const d = Math.hypot(r, 1);
  return { w: r / d, h: 1 / d };
}

// Time and frames

/** Refuses unless exactly two of the named values are given. */
export function needTwo(values: (number | null)[], what: string) {
  check(values.filter((v) => v !== null).length === 2, `Enter exactly two of ${what}.`);
}

/** The exact rate behind shorthand such as 23.976, 29.97, or 59.94. */
export function exactRate(fps: number) {
  for (const n of [24, 30, 48, 60, 120, 240]) {
    const exact = (n * 1000) / 1001;
    if (Math.abs(fps - exact) < (n === 24 ? 0.005 : 0.004)) return exact;
  }
  return fps;
}

export const RATE_HELP =
  'Shorthand such as 23.976, 29.97, and 59.94 uses the exact rate (÷ 1.001).';

/** A length of time in words, such as "1 h 2 min 5 s". */
export function span(seconds: number) {
  if (seconds < 60) {
    const s = round(seconds, seconds < 10 ? 2 : 1);
    if (s < 60) return `${formatNumber(s)} s`;
  }
  const t = Math.round(seconds);
  const parts: [number, string][] = [
    [Math.floor(t / 86400), 'd'],
    [Math.floor(t / 3600) % 24, 'h'],
    [Math.floor(t / 60) % 60, 'min'],
    [t % 60, 's'],
  ];
  const first = parts.findIndex(([v]) => v > 0);
  return parts
    .slice(first, first + 3)
    .filter(([v]) => v > 0)
    .map(([v, u]) => `${formatNumber(v)} ${u}`)
    .join(' ');
}

// Color

export type V3 = [number, number, number];
export type M3 = [V3, V3, V3];

export const map3 = (v: V3, fn: (c: number, i: number) => number): V3 => [
  fn(v[0], 0),
  fn(v[1], 1),
  fn(v[2], 2),
];
export const times = (m: M3, v: V3): V3 =>
  map3(v, (_, i) => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]);

export const COLOR_HELP = 'Hex, rgb(), or hsl(), such as #2e86c1 or rgb(46 134 193).';
export const colorField = (label: string, o: Omit<Parameters<typeof f.text>[0], 'label'> = {}) =>
  f.text({ label, maxLength: 60, help: COLOR_HELP, ...o });

export const wrapHue = (h: number) => {
  const w = ((h % 360) + 360) % 360;
  return w >= 360 ? 0 : w;
};

export const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const toEncoded = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

/** Whole 0–255 channel values, halves rounding up. */
export const channels = (rgb: V3) => map3(rgb, (c) => Math.round(clamp(c, 0, 1) * 255 + 1e-9));
export const toHex = (rgb: V3) =>
  `#${channels(rgb)
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
export const toRgbText = (rgb: V3) => `rgb(${channels(rgb).join(', ')})`;

/** Hue in degrees, saturation and lightness from 0 to 1. */
export function toHsl([r, g, b]: V3): V3 {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [wrapHue(h * 60), clamp(s, 0, 1), l];
}

export function fromHsl([h, s, l]: V3): V3 {
  const a = s * Math.min(l, 1 - l);
  const at = (n: number) => {
    const k = (n + wrapHue(h) / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [at(0), at(8), at(4)];
}

/** Reads an opaque sRGB color, snapped to 8 bits per channel. */
export function readColor(text: string, field: string): V3 {
  const t = text.trim().toLowerCase();
  const bad = (): never =>
    refuse('Enter a color such as #2e86c1, rgb(46, 134, 193), or hsl(204, 62%, 47%).', field);
  const alpha = (): never =>
    refuse('Enter an opaque color without an alpha value, such as #2e86c1.', field);
  const hex = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(t);
  if (hex) {
    let s = hex[1];
    if (s.length === 4 || s.length === 8) alpha();
    if (s.length === 3) s = s.replace(/./g, '$&$&');
    return map3([0, 2, 4], (i) => parseInt(s.slice(i, i + 2), 16) / 255);
  }
  const m = /^(rgb|hsl)a?\s*\(\s*([^()]*)\)$/.exec(t);
  if (!m) return bad();
  const parts = m[2].trim().split(/\s*[,/]\s*|\s+/);
  if (parts.length === 4) alpha();
  if (parts.length !== 3) bad();
  const vals = parts.map((p, i) => {
    const q = /^([+-]?(?:\d+\.?\d*|\.\d+))(%|deg)?$/.exec(p);
    if (!q || Math.abs(+q[1]) > 1e6) return bad();
    const isHue = m[1] === 'hsl' && i === 0;
    if (isHue ? q[2] === '%' : q[2] === 'deg') bad();
    return { v: +q[1], pct: q[2] === '%' };
  });
  let rgb: V3;
  if (m[1] === 'rgb') {
    rgb = map3([0, 1, 2], (i) => {
      const v = vals[i].pct ? vals[i].v / 100 : vals[i].v / 255;
      check(v >= 0 && v <= 1, 'RGB values run from 0 to 255, or 0% to 100%.', field);
      return v;
    });
  } else {
    check(
      [1, 2].every((i) => vals[i].v >= 0 && vals[i].v <= 100),
      'HSL saturation and lightness run from 0% to 100%.',
      field,
    );
    rgb = fromHsl([vals[0].v, vals[1].v / 100, vals[2].v / 100]);
  }
  return map3(channels(rgb), (c) => c / 255);
}
