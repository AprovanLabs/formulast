import { check, defineFormula, f } from 'formulast';
import {
  colorField,
  fromHsl,
  readColor,
  toHex,
  toHsl,
  toRgbText,
  wrapHue,
} from '../_shared/media-expansion';
import { fromOklch, toOklch } from './oklch';

const SCHEMES = {
  complementary: 'Complementary',
  analogous: 'Analogous',
  splitComplementary: 'Split complementary',
  triadic: 'Triadic',
  tetradic: 'Tetradic (rectangle)',
  square: 'Square',
};

function offsets(scheme: keyof typeof SCHEMES, gap: number): number[] {
  switch (scheme) {
    case 'complementary':
      return [0, 180];
    case 'analogous':
      return [-gap, 0, gap];
    case 'splitComplementary':
      return [0, 180 - gap, 180 + gap];
    case 'triadic':
      return [0, 120, 240];
    case 'tetradic':
      return [0, 60, 180, 240];
    case 'square':
      return [0, 90, 180, 270];
  }
}

export default defineFormula({
  title: 'Color harmony',
  summary: 'Builds a complementary, analogous, triadic, or other hue-based palette from one color.',
  about:
    'Each palette keeps the saturation and lightness of your base color and turns only its hue around the color wheel. The HSL wheel is the usual digital one, where red sits opposite cyan. The OKLCH wheel spaces hues more evenly to the eye and holds perceived lightness steady; when a turned hue is too vivid for sRGB screens, its chroma is reduced to fit. Tools that use a painter’s red-yellow-blue wheel, where red sits opposite green, give different pairings. Grays, black, and white have no hue to turn.',
  tags: [
    'color palette',
    'color scheme',
    'complementary colors',
    'analogous colors',
    'triadic colors',
    'color wheel',
    'color theory',
    'design',
    'what colors go with this',
  ],
  equation:
    'hue = (base hue + offset) mod 360°\ncomplementary: 0°, 180°\nanalogous: −gap, 0°, +gap\nsplit complementary: 0°, 180° − gap, 180° + gap\ntriadic: 0°, 120°, 240°\ntetradic: 0°, 60°, 180°, 240°\nsquare: 0°, 90°, 180°, 270°',
  sources: [
    { title: 'Wikipedia, Color scheme', url: 'https://en.wikipedia.org/wiki/Color_scheme' },
    {
      title: 'RMIT, Colour Theory: Interactive colour wheel and colour relationships',
      url: 'https://rmit.pressbooks.pub/colourtheory1/chapter/interactive-colour-wheel/',
    },
    {
      title: 'Björn Ottosson, A perceptual color space for image processing (2020)',
      url: 'https://bottosson.github.io/posts/oklab/',
    },
  ],
  inputs: {
    color: colorField('Base color'),
    scheme: f.choice({ label: 'Harmony', options: SCHEMES, default: 'complementary' }),
    gap: f.number({
      label: 'Spacing',
      unit: '°',
      min: 5,
      max: 60,
      default: 30,
      help: 'Angle between the base color and each neighbor.',
      when: { scheme: ['analogous', 'splitComplementary'] },
      follows: {
        scheme: {
          splitComplementary: { help: 'Angle between the complement and each color beside it.' },
        },
      },
    }),
    wheel: f.choice({
      label: 'Color wheel',
      options: { hsl: 'HSL (standard digital)', oklch: 'OKLCH (perceptually even)' },
      default: 'hsl',
    }),
  },
  outputs: {
    palette: f.list({ label: 'Palette', of: f.text({ label: 'Hex' }) }),
    colors: f.table({
      label: 'Colors',
      columns: {
        role: f.text({ label: 'Role' }),
        hex: f.text({ label: 'Hex' }),
        rgb: f.text({ label: 'RGB' }),
        hue: f.number({ label: 'Hue', unit: '°', decimals: 1 }),
        offset: f.number({ label: 'Offset from base', unit: '°' }),
        reduced: f.boolean({ label: 'Chroma reduced to fit sRGB' }),
      },
    }),
  },
  compute: ({ color, scheme, gap, wheel }) => {
    const base = readColor(color, 'color');
    check(toHsl(base)[1] > 0, 'Gray, black, and white have no hue. Choose a color.', 'color');
    const [h, s, l] = toHsl(base);
    const [L, C, H] = toOklch(base);
    const colors = offsets(scheme, gap).map((offset) => {
      const hue = wrapHue((wheel === 'hsl' ? h : H) + offset);
      const made =
        offset === 0
          ? { rgb: base, reduced: false }
          : wheel === 'hsl'
            ? { rgb: fromHsl([hue, s, l]), reduced: false }
            : fromOklch([L, C, hue]);
      return {
        role: offset === 0 ? 'Base' : `${offset > 0 ? '+' : '−'}${Math.abs(offset)}°`,
        hex: toHex(made.rgb),
        rgb: toRgbText(made.rgb),
        hue,
        offset,
        reduced: made.reduced,
      };
    });
    return { palette: colors.map((c) => c.hex), colors };
  },
  examples: [
    {
      title: 'Complement of a medium blue',
      inputs: { color: '#2e86c1' },
      outputs: {
        palette: ['#2e86c1', '#c1692e'],
        colors: [{ hue: 204.08 }, { hue: 24.08, rgb: 'rgb(193, 105, 46)' }],
      },
      tolerance: 0.01,
    },
    {
      title: 'Analogous warm colors',
      inputs: { color: '#e67e22', scheme: 'analogous' },
      outputs: { palette: ['#e62228', '#e67e22', '#e6e022'] },
    },
    {
      title: 'Split complementary with a wider split',
      inputs: { color: 'rgb(46, 134, 193)', scheme: 'splitComplementary', gap: 40 },
      outputs: { palette: ['#2e86c1', '#c12e55', '#b7c12e'] },
    },
    {
      title: 'Triad with even lightness',
      inputs: { color: '#5b8c5a', scheme: 'triadic', wheel: 'oklch' },
      outputs: {
        palette: ['#5b8c5a', '#627db5', '#ae6763'],
        colors: [{ hue: 143.9 }, { hue: 263.9 }, { hue: 23.9, reduced: false }],
      },
      tolerance: 0.05,
    },
  ],
  refusals: [{ inputs: { color: '#808080' }, message: 'no hue' }],
});
