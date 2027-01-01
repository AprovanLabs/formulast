import { defineFormula, f } from 'formulast';
import { inUs, KG_PER_LB, unitsChoice } from '../_shared/garden-expansion';

// FEDIAF Table VII-8a: % of mature weight = a × ln(weeks) − b.
const CURVES = {
  toy: { name: 'Toy', a: 36.92, b: 43.57, hi: 7 },
  small: { name: 'Small', a: 36.86, b: 48.22, hi: 15 },
  medium: { name: 'Medium', a: 39.88, b: 60.7, hi: 27.5 },
  large: { name: 'Large', a: 36.96, b: 56.18, hi: 47.5 },
  giant: { name: 'Giant', a: 36.61, b: 62.39, hi: Number.POSITIVE_INFINITY },
};
type Size = keyof typeof CURVES;
const SIZES = Object.keys(CURVES) as Size[];

const grown = (s: Size, weeks: number) =>
  Math.min(100, CURVES[s].a * Math.log(weeks) - CURVES[s].b);
const classOf = (kg: number) => SIZES.find((s) => kg <= CURVES[s].hi) ?? 'giant';

const kg = inUs('lb');

export default defineFormula({
  title: 'Adult dog size',
  summary: 'Roughly estimates a puppy’s adult weight from its age, weight, and expected size.',
  about:
    'Small dogs finish growing sooner than large ones, so the same age means a different share of adult weight. This uses the growth curves that FEDIAF publishes for five size classes, valid from 8 weeks to one year, and divides the puppy’s weight by the share expected at its age. Choose the class from the breed or the parents’ weights. If you don’t know, the automatic choice picks the class whose estimate falls inside its own range, which is less dependable. Individual puppies vary, and estimates made before about 12 weeks are the shakiest. The toy curve reaches 100% just before one year and is held there.',
  tags: [
    'puppy weight',
    'how big will my puppy get',
    'puppy growth',
    'adult weight',
    'dog size',
    'growth curve',
    'puppy',
    'pet',
  ],
  equation:
    'adult weight = current weight ÷ share grown\nshare grown (%) = a × ln(age in weeks) − b, at most 100\n≤7 kg: a 36.92, b 43.57\n7–15 kg: 36.86, 48.22\n15–27.5 kg: 39.88, 60.70\n27.5–47.5 kg: 36.96, 56.18\nover 47.5 kg: 36.61, 62.39',
  sources: [
    {
      title: 'FEDIAF Nutritional Guidelines (2025), Table VII-8a, growth curves for puppies',
      url: 'https://europeanpetfood.org/wp-content/uploads/2025/09/FEDIAF-Nutritional-Guidelines_2025.pdf',
    },
  ],
  caution:
    'A rough estimate only. Ask a veterinarian if you are worried that your puppy is growing too fast or too slowly.',
  chart: {
    type: 'line',
    table: 'curve',
    x: 'weeks',
    y: ['projected'],
    title: 'Projected weight up to one year',
  },
  inputs: {
    units: unitsChoice('kg', 'lb'),
    weight: f.number({
      label: 'Puppy’s weight now',
      unit: 'kg',
      min: 0.3,
      max: 100,
      step: 0.1,
      follows: inUs('lb', { min: 0.7, max: 220, step: 0.5 }),
    }),
    age: f.number({
      label: 'Puppy’s age',
      unit: 'weeks',
      min: 8,
      max: 52,
      help: 'From 8 to 52 weeks. One month is about 4.3 weeks.',
    }),
    size: f.choice({
      label: 'Expected adult size',
      default: 'auto',
      options: {
        auto: 'Not sure, estimate it',
        toy: 'Toy (up to 7 kg / 15 lb)',
        small: 'Small (7–15 kg / 15–33 lb)',
        medium: 'Medium (15–27.5 kg / 33–61 lb)',
        large: 'Large (27.5–47.5 kg / 61–105 lb)',
        giant: 'Giant (over 47.5 kg / 105 lb)',
      },
    }),
  },
  outputs: {
    adult: f.number({ label: 'Estimated adult weight', unit: 'kg', decimals: 1, follows: kg }),
    share: f.percent({ label: 'Share of adult weight reached', decimals: 0 }),
    toGain: f.number({ label: 'Weight still to gain', unit: 'kg', decimals: 1, follows: kg }),
    used: f.text({ label: 'Growth curve used' }),
    halfway: f.number({ label: 'Age at half adult weight', unit: 'weeks', decimals: 0 }),
    note: f.optional(f.text({ label: 'Check the size class' })),
    curve: f.table({
      label: 'Projected growth',
      columns: {
        weeks: f.integer({ label: 'Age', unit: 'weeks' }),
        projected: f.number({ label: 'Weight', unit: 'kg', decimals: 1, follows: kg }),
      },
    }),
  },
  compute: ({ units, weight, age, size }) => {
    const now = units === 'us' ? weight * KG_PER_LB : weight;
    const guess = (s: Size) => (now * 100) / grown(s, age);
    const s = size === 'auto' ? (SIZES.find((c) => guess(c) <= CURVES[c].hi) ?? 'giant') : size;
    const c = CURVES[s];
    const share = grown(s, age);
    const adult = (weight * 100) / share;
    const other = classOf(guess(s));
    return {
      adult,
      share,
      toGain: adult - weight,
      used: `${c.name} dogs`,
      halfway: Math.exp((50 + c.b) / c.a),
      note:
        other === s
          ? null
          : `This estimate falls in the ${CURVES[other].name.toLowerCase()} class. Try that class too.`,
      curve: Array.from({ length: 12 }, (_, i) => {
        const weeks = 8 + 4 * i;
        return { weeks, projected: (adult * grown(s, weeks)) / 100 };
      }),
    };
  },
  examples: [
    {
      title: 'Large-breed puppy at 16 weeks',
      inputs: { weight: 14, age: 16, size: 'large' },
      outputs: { share: 46.2949, adult: 30.2409, toGain: 16.2409, halfway: 17.6871, note: null },
      tolerance: 0.001,
    },
    {
      title: '10 lb puppy of unknown size',
      inputs: { units: 'us', weight: 10, age: 12 },
      outputs: { used: 'Small dogs', share: 43.3737, adult: 23.0555 },
      tolerance: 0.001,
    },
    {
      title: 'Giant-breed puppy at 6 months',
      inputs: { weight: 30, age: 26, size: 'giant' },
      outputs: { share: 56.8889, adult: 52.7344, halfway: 21.5403 },
      tolerance: 0.001,
    },
    {
      title: 'Nearly grown toy dog',
      inputs: { weight: 6, age: 50, size: 'toy' },
      outputs: { share: 100, adult: 6, toGain: 0 },
    },
  ],
});
