import { check, defineFormula, f, solve } from 'formulast';
import { ceilCount, inUs, KG_PER_LB, unitsChoice } from '../_shared/garden-expansion';

// UNESCO one-atmosphere equation of state of seawater (1980) at 25 °C.
const T = 25;
const FRESH =
  999.842594 +
  T * (6.793952e-2 + T * (-9.09529e-3 + T * (1.001685e-4 + T * (-1.120083e-6 + T * 6.536332e-9))));
const A = 0.824493 + T * (-4.0899e-3 + T * (7.6438e-5 + T * (-8.2467e-7 + T * 5.3875e-9)));
const B = -5.72466e-3 + T * (1.0227e-4 + T * -1.6546e-6);
const C = 4.8314e-4;

const gravity = (s: number) => 1 + (A * s + B * s ** 1.5 + C * s * s) / FRESH;
const salinity = (sg: number) => (sg <= 1 ? 0 : (solve((s) => gravity(s) - sg, 0, 60) ?? 0));

const vol = inUs('gal');
const mass = inUs('lb', { decimals: 2 });
const adjust = { task: 'adjust' };

export default defineFormula({
  title: 'Aquarium salt mix',
  summary:
    'Works out the salt mix for a new batch of seawater or the change needed to adjust salinity.',
  about:
    'Natural seawater is about 35 ppt, a specific gravity of 1.0264 at 25 °C. Commercial mixes hold some moisture, so they take more than 35 g per liter. The default of 38.2 g/L comes from one maker’s chart, and the amount scales in proportion to salinity; enter the ratio from your own label if you know it. To raise salinity, the result is the extra mix the water needs. To lower it, swap some tank water for fresh water, or add fresh water on top if there is room. Enter the water actually in the system, after rock and sand. Specific gravity follows the 25 °C scale of seawater refractometers. Adjustments are split into equal steps so that no day changes salinity by more than the chosen limit.',
  tags: [
    'salinity',
    'saltwater aquarium',
    'reef tank',
    'marine salt',
    'specific gravity',
    'how much salt for my aquarium',
    'lower salinity',
    'fishkeeping',
    'aquarium',
  ],
  equation:
    'salt mix = volume × mix ratio × (target − current) ÷ 35\ndays = ceil(|target − current| ÷ largest daily change)\nstep = |target − current| ÷ days\nwater to replace on a day = volume × step ÷ salinity at the start of that day\nor fresh water added on top, in total = volume × (current ÷ target − 1)\nspecific gravity = seawater density ÷ fresh water density at 25 °C (UNESCO 1980)',
  sources: [
    {
      title: 'Red Sea, Red Sea Salt user manual (mixing ratio)',
      url: 'https://g1.redseafish.com/wp-content/uploads/2020/06/10031-Red-Sea-Salt-manual-v20a.pdf',
    },
    {
      title: 'Holmes-Farley (2006), Refractometers and Salinity Measurement, Reefkeeping',
      url: 'https://reefkeeping.com/issues/2006-12/rhf/',
    },
    {
      title:
        'UNESCO (1981), Background papers on the International Equation of State of Seawater 1980',
      url: 'https://www.vliz.be/imisdocs/publications/ocrd/270530.pdf',
    },
    {
      title: 'Bulk Reef Supply, Managing Salinity Swings in Reef Tanks',
      url: 'https://www.bulkreefsupply.com/content/post/managing-salinity-swings-in-saltwater-aquarium',
    },
  ],
  caution:
    'Check the result with a calibrated refractometer. Never pour dry salt into a tank with animals, and change salinity slowly when livestock is present.',
  inputs: {
    task: f.choice({
      label: 'Task',
      options: { mix: 'Mix a new batch', adjust: 'Adjust existing water' },
      default: 'mix',
    }),
    units: unitsChoice('L, g', 'gal, lb'),
    volume: f.number({
      label: 'Water volume',
      unit: 'L',
      min: 1,
      max: 100000,
      step: 10,
      follows: inUs('gal', { min: 0.25, max: 25000, step: 5 }),
    }),
    scale: f.choice({
      label: 'Salinity measured as',
      options: { ppt: 'Parts per thousand (ppt)', sg: 'Specific gravity' },
      default: 'ppt',
    }),
    current: f.optional(
      f.number({
        label: 'Current salinity',
        unit: 'ppt',
        min: 0,
        max: 42,
        step: 0.5,
        when: adjust,
        follows: {
          scale: {
            sg: { label: 'Current specific gravity', unit: 'SG', min: 1, max: 1.0317, step: 0.001 },
          },
        },
      }),
    ),
    target: f.number({
      label: 'Target salinity',
      unit: 'ppt',
      min: 1,
      max: 42,
      step: 0.5,
      default: 35,
      follows: {
        scale: {
          sg: {
            label: 'Target specific gravity',
            unit: 'SG',
            min: 1.001,
            max: 1.0317,
            step: 0.001,
            default: 1.0264,
          },
        },
      },
    }),
    ratio: f.number({
      label: 'Salt mix needed for 35 ppt',
      help: 'From the label. The default comes from one common reef mix.',
      unit: 'g/L',
      min: 30,
      max: 50,
      step: 0.1,
      default: 38.2,
      advanced: true,
      follows: inUs('g/gal', { min: 110, max: 190, step: 1, default: 144.6 }),
    }),
    pace: f.number({
      label: 'Largest change per day',
      help: 'A common limit for stocked tanks is 2 ppt a day.',
      unit: 'ppt/day',
      min: 0.5,
      max: 42,
      step: 0.5,
      default: 2,
      advanced: true,
      when: adjust,
    }),
  },
  outputs: {
    salt: f.optional(
      f.number({ label: 'Total salt mix to add', unit: 'g', decimals: 0, follows: mass }),
    ),
    swap: f.optional(
      f.number({
        label: 'Total water to replace with fresh',
        help: 'Remove this much tank water and put back the same amount of fresh water.',
        unit: 'L',
        decimals: 1,
        follows: vol,
      }),
    ),
    topUp: f.optional(
      f.number({
        label: 'Or add this much fresh water in total',
        help: 'An alternative to replacing water. Nothing is removed, so the level rises.',
        unit: 'L',
        decimals: 1,
        follows: vol,
      }),
    ),
    action: f.text({ label: 'What to do' }),
    days: f.optional(f.integer({ label: 'Spread the change over', unit: 'days' })),
    fromPpt: f.optional(f.number({ label: 'Current salinity', unit: 'ppt', decimals: 1 })),
    toPpt: f.number({ label: 'Target salinity', unit: 'ppt', decimals: 1 }),
    toSg: f.number({ label: 'Target specific gravity at 25 °C', decimals: 4 }),
    raisePlan: f.table({
      label: 'Daily plan',
      columns: {
        day: f.integer({ label: 'Day' }),
        amount: f.number({ label: 'Salt mix', unit: 'g', decimals: 0, follows: mass }),
        after: f.number({ label: 'Salinity after', unit: 'ppt', decimals: 1 }),
      },
    }),
    lowerPlan: f.table({
      label: 'Daily plan (use one column, not both)',
      columns: {
        day: f.integer({ label: 'Day' }),
        replace: f.number({ label: 'Replace', unit: 'L', decimals: 1, follows: vol }),
        add: f.number({ label: 'Or add', unit: 'L', decimals: 1, follows: vol }),
        after: f.number({ label: 'Salinity after', unit: 'ppt', decimals: 1 }),
      },
    }),
  },
  compute: ({ task, units, volume, scale, current, target, ratio, pace }) => {
    const read = (x: number) => (scale === 'sg' ? salinity(x) : x);
    const to = read(target);
    const mix = (rise: number) => {
      const grams = (volume * ratio * rise) / 35;
      return units === 'us' ? grams / 1000 / KG_PER_LB : grams;
    };
    const base = {
      salt: null,
      swap: null,
      topUp: null,
      days: null,
      fromPpt: null,
      toPpt: to,
      toSg: gravity(to),
      raisePlan: [],
      lowerPlan: [],
    };
    if (task === 'mix')
      return {
        ...base,
        salt: mix(to),
        action: 'Dissolve the salt mix in fresh water in a separate container.',
      };

    check(current !== null, 'Enter the current salinity of the water.', 'current');
    const from = read(current);
    const change = to - from;
    if (Math.abs(change) < 1e-9)
      return { ...base, fromPpt: from, action: 'The water is already at the target.' };

    const days = ceilCount(Math.abs(change) / pace);
    const step = change / days;
    const plan = Array.from({ length: days }, (_, i) => ({
      day: i + 1,
      before: from + step * i,
      after: i === days - 1 ? to : from + step * (i + 1),
    }));
    const common = { ...base, days, fromPpt: from };

    if (change > 0)
      return {
        ...common,
        salt: mix(change),
        action:
          'Add this much extra salt mix, dissolved outside the display tank. One way is to mix it into water taken from the tank.',
        raisePlan: plan.map(({ day, after }) => ({ day, amount: mix(step), after })),
      };

    const lowerPlan = plan.map(({ day, before, after }) => ({
      day,
      replace: volume * (1 - after / before),
      add: volume * from * (1 / after - 1 / before),
      after,
    }));
    return {
      ...common,
      swap: lowerPlan.reduce((total, d) => total + d.replace, 0),
      topUp: volume * (from / to - 1),
      action: 'Dilute with fresh water, such as RO/DI water, by one of the two methods.',
      lowerPlan,
    };
  },
  examples: [
    {
      title: '100 L of seawater at 35 ppt',
      inputs: { volume: 100 },
      outputs: { salt: 3820, toPpt: 35, toSg: 1.0264 },
      tolerance: 0.00005,
    },
    {
      title: '20 gallons at 33 ppt',
      inputs: { units: 'us', volume: 20, target: 33 },
      outputs: { salt: 6.0114, toSg: 1.0249 },
      tolerance: 0.0001,
    },
    {
      title: 'Raise 50 gallons from 1.024 to 1.0264',
      inputs: {
        task: 'adjust',
        units: 'us',
        volume: 50,
        scale: 'sg',
        current: 1.024,
        target: 1.0264,
      },
      outputs: {
        salt: 1.4432,
        days: 2,
        fromPpt: 31.8667,
        toPpt: 35.0357,
        raisePlan: [
          { day: 1, amount: 0.7216 },
          { day: 2, amount: 0.7216, after: 35.0357 },
        ],
      },
      tolerance: 0.0002,
    },
    {
      title: 'Lower 200 L from 39 to 35 ppt',
      inputs: { task: 'adjust', volume: 200, current: 39 },
      outputs: {
        swap: 21.0672,
        topUp: 22.8571,
        days: 2,
        lowerPlan: [
          { day: 1, replace: 10.2564, after: 37 },
          { day: 2, replace: 10.8108, after: 35 },
        ],
      },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { task: 'adjust', volume: 100 }, message: 'current salinity' }],
});
