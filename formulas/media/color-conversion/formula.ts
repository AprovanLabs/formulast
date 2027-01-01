import { defineFormula, f } from 'formulast';
import { hex, labToLch, num, parse, toHsv, toOklab, type V3 } from './color';

export default defineFormula({
  title: 'Color conversion',
  summary: 'Converts a color between hex, RGB, HSL, HSV, CMYK, OKLCH, and Oklab.',
  about:
    'Paste a color in any of the supported notations and read it in all the others. OKLCH and Oklab are perceptually even spaces, which makes them good for building palettes with consistent lightness. When an OKLCH color lies outside the sRGB range, its chroma is reduced at the same lightness and hue until it fits. CMYK here is the simple arithmetic conversion; real print work needs the printer’s color profile. Transparency values are ignored.',
  tags: [
    'color converter',
    'hex to rgb',
    'rgb to hex',
    'hsl',
    'hsv',
    'cmyk',
    'oklch',
    'oklab',
    'color',
    'how to convert a color',
  ],
  sources: [
    { title: 'W3C, CSS Color Module Level 4', url: 'https://www.w3.org/TR/css-color-4/' },
    {
      title: 'Björn Ottosson, A perceptual color space for image processing (2020)',
      url: 'https://bottosson.github.io/posts/oklab/',
    },
  ],
  inputs: {
    color: f.text({
      label: 'Color',
      maxLength: 80,
      help: 'Hex, rgb(), hsl(), hsv(), cmyk(), oklch(), or oklab().',
    }),
  },
  outputs: {
    hex: f.text({ label: 'Hex' }),
    rgb: f.text({ label: 'RGB' }),
    hsl: f.text({ label: 'HSL' }),
    hsv: f.text({ label: 'HSV' }),
    cmyk: f.text({ label: 'CMYK' }),
    oklch: f.text({ label: 'OKLCH' }),
    oklab: f.text({ label: 'Oklab' }),
    lightness: f.number({ label: 'OKLCH lightness', decimals: 3 }),
    chroma: f.number({ label: 'OKLCH chroma', decimals: 3 }),
    hueAngle: f.number({ label: 'OKLCH hue', unit: '°', decimals: 1 }),
    gamutMapped: f.boolean({ label: 'Adjusted to fit sRGB' }),
  },
  compute: ({ color }) => {
    const { rgb, clipped } = parse(color);
    const c = rgb.map((v) => Math.round(v * 255));
    const q = c.map((v) => v / 255) as V3;
    const { h, s, v, l, sl } = toHsv(q);
    const lab = toOklab(q);
    const [L, C, H] = labToLch(lab);
    const pc = (x: number) => `${num(x * 100, 1)}%`;
    const k = 1 - v;
    const ink = [0, 1, 2].map((i) => (v > 0 ? (v - q[i]) / v : 0));
    return {
      hex: hex(q),
      rgb: `rgb(${c.join(' ')})`,
      hsl: `hsl(${num(h, 1)} ${pc(sl)} ${pc(l)})`,
      hsv: `hsv(${num(h, 1)} ${pc(s)} ${pc(v)})`,
      cmyk: `cmyk(${[...ink, k].map(pc).join(' ')})`,
      oklch: `oklch(${num(L * 100, 1)}% ${num(C, 3)} ${num(H, 1)})`,
      oklab: `oklab(${num(lab[0] * 100, 1)}% ${num(lab[1], 3)} ${num(lab[2], 3)})`,
      lightness: L,
      chroma: C,
      hueAngle: H,
      gamutMapped: clipped,
    };
  },
  examples: [
    {
      title: 'Blue from hex',
      inputs: { color: '#3b82f6' },
      outputs: {
        rgb: 'rgb(59 130 246)',
        hsl: 'hsl(217.2 91.2% 59.8%)',
        hsv: 'hsv(217.2 76% 96.5%)',
        cmyk: 'cmyk(76% 47.2% 0% 3.5%)',
        oklch: 'oklch(62.3% 0.188 259.8)',
      },
    },
    {
      title: 'Pure blue in OKLCH',
      inputs: { color: 'rgb(0, 0, 255)' },
      outputs: {
        hex: '#0000ff',
        hsl: 'hsl(240 100% 50%)',
        lightness: 0.452,
        chroma: 0.313,
        hueAngle: 264.1,
      },
      tolerance: 0.05,
    },
    {
      title: 'Yellow from HSL',
      inputs: { color: 'hsl(60deg 100% 50%)' },
      outputs: { hex: '#ffff00', oklch: 'oklch(96.8% 0.211 109.8)', cmyk: 'cmyk(0% 0% 100% 0%)' },
    },
    {
      title: 'Red from OKLCH',
      inputs: { color: 'oklch(0.628 0.2577 29.23)' },
      outputs: { hex: '#ff0000', gamutMapped: false },
    },
    {
      title: 'Orange from CMYK',
      inputs: { color: 'cmyk(0% 50% 100% 0%)' },
      outputs: { hex: '#ff8000', oklab: 'oklab(73.2% 0.112 0.148)' },
    },
    {
      title: 'Outside sRGB',
      inputs: { color: 'oklch(70% 0.4 150)' },
      outputs: { gamutMapped: true },
    },
  ],
  refusals: [{ inputs: { color: 'blurple' }, message: '#3b82f6' }],
});
