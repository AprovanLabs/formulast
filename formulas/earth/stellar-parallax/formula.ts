import { check, defineFormula, f } from 'formulast';
import { ARCSEC, AU_KM, astronomy, LY_PER_PC, need } from '../_shared/astro';

const PER_ARCSEC = { mas: 1000, arcsec: 1, uas: 1e6 };
const angleUnit = { angleUnit: { arcsec: { unit: '″' }, uas: { unit: 'µas' } } };

export default defineFormula({
  title: 'Stellar parallax',
  summary:
    'Finds a star’s distance from its parallax angle, or the parallax expected at a given distance.',
  about:
    'As Earth orbits the Sun, a nearby star seems to shift against the distant background. Parallax is half of that yearly shift, the angle that one astronomical unit spans as seen from the star. Catalogs such as Gaia list it in milliarcseconds. Inverting the angle works well for precise measurements. When the uncertainty exceeds about 10 to 20 percent of the angle, the simple inverse becomes biased and a statistical estimate is safer.',
  tags: [
    'stellar parallax',
    'parallax',
    'parsec',
    'parallax to distance',
    'milliarcseconds',
    'gaia',
    'distance to a star',
    'light years',
  ],
  equation: 'd (pc) = 1 ÷ p (arcsec) = 1000 ÷ p (mas)\n1 pc = 648000/π au ≈ 3.2616 ly',
  sources: [
    astronomy('19-1-fundamental-units-of-distance', 'Fundamental Units of Distance'),
    {
      title: 'Bailer-Jones (2015), Estimating distances from parallaxes, PASP 127, 994',
      url: 'https://arxiv.org/abs/1507.02105',
    },
  ],
  headline: { find: { angle: 'angle' } },
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'distance',
      options: { distance: 'Distance from parallax', angle: 'Parallax from distance' },
    }),
    angleUnit: f.choice({
      label: 'Angle unit',
      default: 'mas',
      options: { mas: 'Milliarcseconds', arcsec: 'Arcseconds', uas: 'Microarcseconds' },
    }),
    parallax: f.optional(
      f.number({
        label: 'Parallax angle',
        unit: 'mas',
        follows: angleUnit,
        min: 1e-6,
        max: 1e10,
        when: { find: 'distance' },
      }),
    ),
    error: f.optional(
      f.number({
        label: 'Uncertainty',
        unit: 'mas',
        follows: angleUnit,
        min: 0,
        max: 1e10,
        when: { find: 'distance' },
        help: 'Optional, in the same unit as the angle.',
      }),
    ),
    distanceUnit: f.choice({
      label: 'Distance unit',
      default: 'pc',
      options: { pc: 'Parsecs', ly: 'Light-years' },
      when: { find: 'angle' },
    }),
    distance: f.optional(
      f.number({
        label: 'Distance',
        unit: 'pc',
        follows: { distanceUnit: { ly: { unit: 'ly' } } },
        min: 0.01,
        max: 1e9,
        when: { find: 'angle' },
      }),
    ),
  },
  outputs: {
    parsecs: f.number({ label: 'Distance', unit: 'pc' }),
    lightYears: f.number({ label: 'Distance in light-years', unit: 'ly' }),
    angle: f.number({ label: 'Parallax angle', unit: 'mas', follows: angleUnit }),
    near: f.optional(f.number({ label: 'Near end of range', unit: 'pc' })),
    far: f.optional(f.number({ label: 'Far end of range', unit: 'pc' })),
    quality: f.optional(f.text({ label: 'Reliability' })),
    au: f.number({ label: 'Distance in astronomical units', unit: 'au' }),
    km: f.number({ label: 'Distance in kilometers', unit: 'km' }),
  },
  compute: (i) => {
    const k = PER_ARCSEC[i.angleUnit];
    let d: number;
    let near: number | null = null,
      far: number | null = null,
      quality: string | null = null;
    if (i.find === 'distance') {
      const p = need(i.parallax, 'parallax', 'the parallax angle') / k;
      check(
        p < 3600,
        'That angle is too large for a stellar parallax. Check the unit.',
        'parallax',
      );
      d = 1 / p;
      if (i.error !== null) {
        const e = i.error / k;
        near = 1 / (p + e);
        far = e < p ? 1 / (p - e) : null;
        const r = e / p;
        quality =
          r <= 0.1
            ? 'Good: the simple inverse is reliable'
            : r <= 0.2
              ? 'Fair: some bias is possible'
              : r < 1
                ? 'Poor: prefer a statistical distance estimate'
                : 'Too uncertain to bound the far end';
      }
    } else {
      d = need(i.distance, 'distance', 'the distance') / (i.distanceUnit === 'ly' ? LY_PER_PC : 1);
    }
    return {
      parsecs: d,
      lightYears: d * LY_PER_PC,
      angle: k / d,
      near,
      far,
      quality,
      au: d * ARCSEC,
      km: d * ARCSEC * AU_KM,
    };
  },
  examples: [
    {
      title: 'Proxima Centauri',
      inputs: { parallax: 768.07, error: 0.05 },
      outputs: { parsecs: 1.30196466, lightYears: 4.24644079, far: 1.30204943 },
    },
    {
      title: 'Sirius in arcseconds',
      inputs: { angleUnit: 'arcsec', parallax: 0.37921 },
      outputs: { parsecs: 2.63706126 },
    },
    {
      title: 'A distant star in microarcseconds',
      inputs: { angleUnit: 'uas', parallax: 200, error: 100 },
      outputs: { parsecs: 5000, near: 3333.33333, far: 10000 },
    },
    {
      title: 'Parallax at 100 parsecs',
      inputs: { find: 'angle', distance: 100 },
      outputs: { angle: 10 },
    },
    {
      title: 'Parallax at 100 light-years',
      inputs: { find: 'angle', distanceUnit: 'ly', distance: 100 },
      outputs: { angle: 32.6156378 },
    },
  ],
});
