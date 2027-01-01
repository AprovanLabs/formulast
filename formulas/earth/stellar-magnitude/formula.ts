import { check, defineFormula, f } from 'formulast';
import { astronomy, LY_PER_PC } from '../_shared/astro';

export default defineFormula({
  title: 'Stellar magnitude',
  summary:
    'Converts among apparent magnitude, absolute magnitude, and distance, and compares brightness.',
  about:
    'Give any two of apparent magnitude, absolute magnitude, and distance. Lower magnitudes are brighter, and five magnitudes make a factor of 100 in brightness. Absolute magnitude is how bright the object would look from 10 parsecs. Dust between the stars dims distant objects, so add an extinction value if you know one. The comparison with the Sun uses a visual absolute magnitude of 4.83 and covers visible light only.',
  tags: [
    'stellar magnitude',
    'absolute magnitude',
    'apparent magnitude',
    'distance modulus',
    'pogson ratio',
    'brightness ratio',
    'luminosity',
    'how bright is a star',
  ],
  equation:
    'm − M = 5·log₁₀(d ÷ 10 pc) + A\nbrightness ratio = 10^(0.4·Δm)\nL ÷ L☉ = 10^(0.4·(4.83 − M))',
  sources: [
    astronomy('17-1-the-brightness-of-stars', 'The Brightness of Stars'),
    astronomy('19-2-surveying-the-stars', 'Surveying the Stars'),
  ],
  solve: { inputs: ['apparent', 'absolute', 'distance'], count: 2 },
  headline: 'solved',
  inputs: {
    apparent: f.optional(f.number({ label: 'Apparent magnitude', min: -40, max: 50 })),
    absolute: f.optional(f.number({ label: 'Absolute magnitude', min: -40, max: 50 })),
    distance: f.optional(
      f.number({
        label: 'Distance',
        unit: 'pc',
        min: 1e-6,
        max: 1e11,
        follows: { unit: { ly: { unit: 'ly' } } },
      }),
    ),
    unit: f.choice({
      label: 'Distance unit',
      default: 'pc',
      options: { pc: 'Parsecs', ly: 'Light-years' },
    }),
    compare: f.optional(
      f.number({
        label: 'Compare with another magnitude',
        min: -40,
        max: 50,
        help: 'Optional. Shows how much brighter this object looks than that one.',
      }),
    ),
    extinction: f.number({
      label: 'Interstellar extinction',
      unit: 'mag',
      min: 0,
      max: 40,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    m: f.number({ label: 'Apparent magnitude', decimals: 2 }),
    abs: f.number({ label: 'Absolute magnitude', decimals: 2 }),
    parsecs: f.number({ label: 'Distance', unit: 'pc' }),
    lightYears: f.number({ label: 'Distance in light-years', unit: 'ly' }),
    modulus: f.number({ label: 'Distance modulus', unit: 'mag', decimals: 2 }),
    luminosity: f.number({ label: 'Visible luminosity vs. the Sun', unit: '×' }),
    ratio: f.optional(f.number({ label: 'Brightness vs. the comparison', unit: '×' })),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: (i) => {
    check(
      [i.apparent, i.absolute, i.distance].filter((v) => v !== null).length === 2,
      'Give exactly two of apparent magnitude, absolute magnitude, and distance.',
    );
    const A = i.extinction;
    let m = i.apparent ?? 0;
    let M = i.absolute ?? 0;
    let d = (i.distance ?? 0) / (i.unit === 'ly' ? LY_PER_PC : 1);
    let solved: string;
    if (i.distance === null) {
      d = 10 ** ((m - M - A) / 5 + 1);
      solved = i.unit === 'ly' ? 'lightYears' : 'parsecs';
    } else if (i.absolute === null) {
      M = m - A - 5 * Math.log10(d / 10);
      solved = 'abs';
    } else {
      m = M + A + 5 * Math.log10(d / 10);
      solved = 'm';
    }
    return {
      m,
      abs: M,
      parsecs: d,
      lightYears: d * LY_PER_PC,
      modulus: 5 * Math.log10(d / 10),
      luminosity: 10 ** (0.4 * (4.83 - M)),
      ratio: i.compare === null ? null : 10 ** (0.4 * (i.compare - m)),
      solved,
    };
  },
  examples: [
    {
      title: 'Sirius',
      inputs: { apparent: -1.46, distance: 2.64, compare: 0.03 },
      outputs: { abs: 1.43198037, ratio: 3.94457302 },
    },
    {
      title: 'The Sun from 100 parsecs',
      inputs: { absolute: 4.83, distance: 100 },
      outputs: { m: 9.83, luminosity: 1 },
    },
    {
      title: 'Distance from both magnitudes',
      inputs: { apparent: 10, absolute: 5 },
      outputs: { parsecs: 100, lightYears: 326.156378 },
    },
    {
      title: 'Vega in light-years',
      inputs: { apparent: 0.03, distance: 25, unit: 'ly' },
      outputs: { abs: 0.607429333 },
    },
    {
      title: 'Behind dust',
      inputs: { apparent: 12, absolute: 0, extinction: 2 },
      outputs: { parsecs: 1000 },
    },
  ],
});
