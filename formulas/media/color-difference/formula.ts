import { check, defineFormula, f } from 'formulast';
import { colorField, readColor, toHex, type V3 } from '../_shared/media-expansion';
import { deltaE76, deltaE2000, labToRgb, rgbToLab } from './lab';

const screen = { format: 'srgb' };
const lab = { format: 'lab' };
const lightness = (label: string) => f.optional(f.number({ label, min: 0, max: 100, when: lab }));
const axis = (label: string, help: string) =>
  f.optional(f.number({ label, min: -200, max: 200, when: lab, help }));
const A = 'Negative is greener, positive is redder.';
const B = 'Negative is bluer, positive is yellower.';

function given<T>(v: T | null, field: string, what: string): T {
  check(v !== null, `Enter the ${what}.`, field);
  return v;
}

export default defineFormula({
  title: 'Color difference',
  summary: 'Measures how different two colors look with the CIEDE2000 and CIE76 formulas.',
  about:
    'Use this to compare a sample with a reference, such as a print against a proof or two shades in a design. CIEDE2000 (ΔE00) corrects for unevenness in CIELAB and is the better guide for small differences; it is computed here with all three weighting factors at 1. CIE76 (ΔE*ab) is the plain distance in CIELAB. Published estimates of a just noticeable difference vary, roughly 1 to 2.3, so set the tolerance your own work requires. Screen colors are converted to CIELAB relative to D65, or adapted to D50 as in print work and CSS. For measured Lab values, the white point affects only the preview swatches.',
  tags: [
    'delta e',
    'ciede2000',
    'de2000',
    'cie76',
    'delta e 2000',
    'cielab',
    'color matching',
    'color tolerance',
    'how different are two colors',
  ],
  equation:
    'ΔE*ab = √(ΔL*² + Δa*² + Δb*²)\nΔE00 = √((ΔL′/SL)² + (ΔC′/SC)² + (ΔH′/SH)² + RT·(ΔC′/SC)·(ΔH′/SH))\nΔC*ab = C*₂ − C*₁\nΔH*ab = √(ΔE*ab² − ΔL*² − ΔC*ab²)',
  sources: [
    {
      title:
        'Sharma, Wu, and Dalal, The CIEDE2000 Color-Difference Formula: Implementation Notes, Supplementary Test Data, and Mathematical Observations (2005)',
      url: 'https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/',
    },
    {
      title: 'W3C, CSS Color Module Level 4: sample code for color conversions',
      url: 'https://www.w3.org/TR/css-color-4/#color-conversion-code',
    },
    {
      title: 'Wikipedia, Color difference',
      url: 'https://en.wikipedia.org/wiki/Color_difference',
    },
  ],
  inputs: {
    format: f.choice({
      label: 'Enter colors as',
      options: { srgb: 'Screen colors (sRGB)', lab: 'CIELAB values' },
      default: 'srgb',
    }),
    reference: f.optional(colorField('Reference color', { when: screen })),
    sample: f.optional(colorField('Sample color', { when: screen })),
    referenceL: lightness('Reference L*'),
    referenceA: axis('Reference a*', A),
    referenceB: axis('Reference b*', B),
    sampleL: lightness('Sample L*'),
    sampleA: axis('Sample a*', A),
    sampleB: axis('Sample b*', B),
    tolerance: f.optional(
      f.number({
        label: 'Allowed ΔE00',
        min: 0,
        max: 200,
        help: 'Optional pass or fail limit for CIEDE2000.',
      }),
    ),
    white: f.choice({
      label: 'Reference white',
      options: { d65: 'D65 (screens)', d50: 'D50 (print and CSS Lab)' },
      default: 'd65',
      advanced: true,
    }),
  },
  outputs: {
    de2000: f.number({ label: 'CIEDE2000 (ΔE00)', decimals: 2 }),
    de76: f.number({ label: 'CIE76 (ΔE*ab)', decimals: 2 }),
    withinTolerance: f.optional(f.boolean({ label: 'Within allowed ΔE00' })),
    deltaL: f.number({
      label: 'Lightness change (ΔL*)',
      decimals: 2,
      help: 'Sample minus reference. Positive means the sample is lighter.',
    }),
    deltaC: f.number({
      label: 'Chroma change (ΔC*ab)',
      decimals: 2,
      help: 'Sample minus reference. Positive means the sample is more colorful.',
    }),
    deltaH: f.number({
      label: 'Hue difference (ΔH*ab)',
      decimals: 2,
      help: 'Size of the part of CIE76 that comes from hue.',
    }),
    colors: f.table({
      label: 'Colors compared',
      columns: {
        role: f.text({ label: 'Color' }),
        hex: f.text({ label: 'sRGB preview' }),
        l: f.number({ label: 'L*', decimals: 2 }),
        a: f.number({ label: 'a*', decimals: 2 }),
        b: f.number({ label: 'b*', decimals: 2 }),
        clipped: f.boolean({ label: 'Preview clipped' }),
      },
    }),
  },
  compute: (i) => {
    const read = (side: 'reference' | 'sample') => {
      if (i.format === 'srgb') {
        const rgb = readColor(given(i[side], side, `${side} color`), side);
        return { lab: rgbToLab(rgb, i.white), rgb, clipped: false };
      }
      const part = (k: 'L' | 'A' | 'B') => {
        const name = `${side}${k}` as const;
        return given(i[name], name, `${side} ${k === 'L' ? 'L' : k.toLowerCase()}*`);
      };
      const value: V3 = [part('L'), part('A'), part('B')];
      return { lab: value, ...labToRgb(value, i.white) };
    };
    const one = read('reference');
    const two = read('sample');
    const de2000 = deltaE2000(one.lab, two.lab);
    const de76 = deltaE76(one.lab, two.lab);
    const deltaL = two.lab[0] - one.lab[0];
    const deltaC = Math.hypot(two.lab[1], two.lab[2]) - Math.hypot(one.lab[1], one.lab[2]);
    const row = (role: string, c: typeof one) => ({
      role,
      hex: toHex(c.rgb),
      l: c.lab[0],
      a: c.lab[1],
      b: c.lab[2],
      clipped: c.clipped,
    });
    return {
      de2000,
      de76,
      withinTolerance: i.tolerance === null ? null : de2000 <= i.tolerance,
      deltaL,
      deltaC,
      deltaH: Math.sqrt(Math.max(0, de76 ** 2 - deltaL ** 2 - deltaC ** 2)),
      colors: [row('Reference', one), row('Sample', two)],
    };
  },
  examples: [
    {
      title: 'Two close blues',
      inputs: { reference: '#3b6ea5', sample: '#3f72a8', tolerance: 2 },
      outputs: {
        de2000: 1.4871,
        de76: 1.7541,
        withinTolerance: true,
        deltaL: 1.5108,
        deltaC: -0.6354,
        deltaH: 0.6251,
      },
      tolerance: 0.002,
    },
    {
      title: 'Sharma test pair 1',
      inputs: {
        format: 'lab',
        referenceL: 50,
        referenceA: 2.6772,
        referenceB: -79.7751,
        sampleL: 50,
        sampleA: 0,
        sampleB: -82.7485,
      },
      outputs: { de2000: 2.0425, de76: 4.0011, deltaC: 2.9285, deltaH: 2.7263 },
      tolerance: 0.00006,
    },
    {
      title: 'Sharma test pair 17',
      inputs: {
        format: 'lab',
        referenceL: 50,
        referenceA: 2.5,
        referenceB: 0,
        sampleL: 73,
        sampleA: 25,
        sampleB: -18,
        tolerance: 3,
      },
      outputs: { de2000: 27.1492, de76: 36.868, deltaL: 23, withinTolerance: false },
      tolerance: 0.00006,
    },
    {
      title: 'Red and orange under D50',
      inputs: { reference: '#c0392b', sample: '#d35400', white: 'd50' },
      outputs: { de2000: 13.5821, de76: 24.1087, deltaL: 7.4143, deltaH: 19.3193 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { reference: '#000000' }, message: 'sample color' },
    { inputs: { format: 'lab', referenceL: 50 }, message: 'reference a*' },
  ],
});
