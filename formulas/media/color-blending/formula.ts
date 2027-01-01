import { defineFormula, f } from 'formulast';
import {
  colorField,
  map3,
  readColor,
  toEncoded,
  toHex,
  toLinear,
  toRgbText,
} from '../_shared/media-expansion';

type Mix = (b: number, s: number) => number;
const multiply: Mix = (b, s) => b * s;
const screen: Mix = (b, s) => b + s - b * s;
const hardLight: Mix = (b, s) => (s <= 0.5 ? multiply(b, 2 * s) : screen(b, 2 * s - 1));

const MODES = {
  normal: ['Normal', (_b, s) => s],
  multiply: ['Multiply', multiply],
  screen: ['Screen', screen],
  overlay: ['Overlay', (b, s) => hardLight(s, b)],
  darken: ['Darken', (b, s) => Math.min(b, s)],
  lighten: ['Lighten', (b, s) => Math.max(b, s)],
  colorDodge: ['Color dodge', (b, s) => (b === 0 ? 0 : s === 1 ? 1 : Math.min(1, b / (1 - s)))],
  colorBurn: ['Color burn', (b, s) => (b === 1 ? 1 : s === 0 ? 0 : 1 - Math.min(1, (1 - b) / s))],
  hardLight: ['Hard light', hardLight],
  softLight: [
    'Soft light',
    (b, s) => {
      if (s <= 0.5) return b - (1 - 2 * s) * b * (1 - b);
      const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
      return b + (2 * s - 1) * (d - b);
    },
  ],
  difference: ['Difference', (b, s) => Math.abs(b - s)],
  exclusion: ['Exclusion', (b, s) => b + s - 2 * b * s],
} satisfies Record<string, [string, Mix]>;
type Mode = keyof typeof MODES;

export default defineFormula({
  title: 'Color blending',
  summary: 'Finds the solid color seen when a translucent layer sits over a background.',
  about:
    'Use this to replace a semi-transparent overlay with one flat color, or to check what an overlay will look like. It follows the W3C compositing and blending rules over an opaque background. By default the math runs on ordinary gamma-encoded sRGB values, as web browsers do. Choose linear light to match renderers and compositors that blend in linear space. Some image editors define modes such as soft light differently, so their results can vary. Each channel is rounded to the nearest 8-bit value.',
  tags: [
    'alpha blending',
    'alpha compositing',
    'opacity',
    'transparency',
    'rgba to hex',
    'blend modes',
    'overlay color',
    'color mixing',
    'what color is this overlay',
  ],
  equation:
    'result = α × B(background, layer) + (1 − α) × background\nnormal: B = layer\nmultiply: B = background × layer\nscreen: B = background + layer − background × layer',
  sources: [
    {
      title: 'W3C, Compositing and Blending Level 1',
      url: 'https://www.w3.org/TR/compositing-1/#blending',
    },
  ],
  inputs: {
    layer: colorField('Layer color'),
    opacity: f.percent({ label: 'Layer opacity', min: 0, max: 100 }),
    background: colorField('Background color', { default: '#ffffff' }),
    mode: f.choice({
      label: 'Blend mode',
      options: Object.fromEntries(Object.entries(MODES).map(([k, v]) => [k, v[0]])) as Record<
        Mode,
        string
      >,
      default: 'normal',
    }),
    space: f.choice({
      label: 'Blend in',
      options: { srgb: 'sRGB (as browsers do)', linear: 'Linear light' },
      default: 'srgb',
      advanced: true,
    }),
  },
  outputs: {
    result: f.text({ label: 'Resulting color' }),
    resultRgb: f.text({ label: 'Resulting color in RGB' }),
    layerHex: f.text({ label: 'Layer' }),
    backgroundHex: f.text({ label: 'Background' }),
    css: f.optional(
      f.text({ label: 'Layer as a CSS color', help: 'The translucent layer itself.' }),
    ),
  },
  compute: ({ layer, opacity, background, mode, space }) => {
    const top = readColor(layer, 'layer');
    const under = readColor(background, 'background');
    const mix: Mix = MODES[mode][1];
    const a = opacity / 100;
    const into = space === 'linear' ? toLinear : (c: number) => c;
    const out = space === 'linear' ? toEncoded : (c: number) => c;
    const mixed = map3(top, (c, i) => {
      const b = into(under[i]);
      return out(a * mix(b, into(c)) + (1 - a) * b);
    });
    return {
      result: toHex(mixed),
      resultRgb: toRgbText(mixed),
      layerHex: toHex(top),
      backgroundHex: toHex(under),
      css:
        mode === 'normal' && space === 'srgb'
          ? `rgba(${toRgbText(top).slice(4, -1)}, ${+a.toFixed(4)})`
          : null,
    };
  },
  examples: [
    {
      title: 'Black scrim over white',
      inputs: { layer: '#000000', opacity: 40 },
      outputs: { result: '#999999', resultRgb: 'rgb(153, 153, 153)', css: 'rgba(0, 0, 0, 0.4)' },
    },
    {
      title: 'Half-transparent blue over red',
      inputs: { layer: '#0000ff', opacity: 50, background: '#ff0000' },
      outputs: { result: '#800080' },
    },
    {
      title: 'Orange multiplied over blue',
      inputs: { layer: '#ff8000', opacity: 60, background: '#3366cc', mode: 'multiply' },
      outputs: { result: '#334852', resultRgb: 'rgb(51, 72, 82)', css: null },
    },
    {
      title: 'Half black over white in linear light',
      inputs: { layer: '#000', opacity: 50, space: 'linear' },
      outputs: { result: '#bcbcbc' },
    },
  ],
  refusals: [{ inputs: { layer: 'rgba(0, 0, 0, 0.5)', opacity: 50 }, message: 'alpha' }],
});
