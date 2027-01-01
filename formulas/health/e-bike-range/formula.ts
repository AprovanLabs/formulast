import { check, defineFormula, f } from 'formulast';
import { KG_PER_LB, KM_PER_MI, per, systemField } from '../_shared/fitness';

// Wh per km on the flat (Gazelle averages for 500 Wh) and assumed assist ratio.
const LEVELS = {
  eco: ['Eco', 500 / 96, 0.4],
  tour: ['Tour', 500 / 70, 1.0],
  sport: ['Sport', 500 / 55, 1.5],
  turbo: ['Turbo', 500 / 45, 2.5],
} as const;
type L = keyof typeof LEVELS;

export default defineFormula({
  title: 'E-bike range',
  summary:
    'Estimates how far an electric bike can go from its battery size, assist level, and climbing.',
  about:
    'Flat-road consumption comes from one maker’s average ranges for a 500 Wh city e-bike, roughly 5 Wh per km in Eco up to 11 in Turbo. Climbing adds the motor’s share of the energy needed to lift rider and bike, assuming the motor supplies 40, 100, 150, or 250% of the rider’s effort and is 75% efficient. Faster bikes, throttle riding, headwinds, cold weather, and soft tires all use more. If you know your own consumption from past rides, enter it for a closer estimate.',
  tags: [
    'e-bike range',
    'ebike range',
    'electric bike battery',
    'how far can my e-bike go',
    'wh per km',
    'battery range',
    'pedal assist',
    'e-bike',
    'cycling',
  ],
  equation:
    'range = usable Wh ÷ Wh per km\nWh per km = flat use + mass × g × climb per km ÷ 3,600 ÷ 0.75 × motor share\nmotor share = assist ÷ (1 + assist)',
  sources: [
    {
      title: 'Gazelle, What is the range of my electric bike?',
      url: 'https://www.gazellebikes.com/en-ca/advice/range',
    },
  ],
  inputs: {
    battery: f.number({
      label: 'Battery capacity',
      unit: 'Wh',
      min: 50,
      max: 5000,
      help: 'Volts × amp-hours if only those are given.',
    }),
    level: f.choice<L>({
      label: 'Assist level',
      default: 'tour',
      options: {
        eco: 'Eco (low)',
        tour: 'Tour (medium)',
        sport: 'Sport (high)',
        turbo: 'Turbo (maximum)',
      },
    }),
    units: systemField(),
    climb: f.number({
      label: 'Climbing per 10 km',
      unit: 'm',
      min: 0,
      max: 1000,
      default: 0,
      help: '0 for flat, about 50 m for rolling, 150 m or more for hilly.',
      follows: {
        units: {
          imperial: {
            label: 'Climbing per 10 miles',
            unit: 'ft',
            max: 5000,
            help: '0 for flat, about 250 ft for rolling, 800 ft or more for hilly.',
          },
        },
      },
    }),
    mass: f.number({
      label: 'Rider, bike, and cargo',
      unit: 'kg',
      min: 40,
      max: 300,
      default: 100,
      follows: { units: { imperial: { unit: 'lb', min: 90, max: 660, default: 220 } } },
    }),
    charge: f.percent({ label: 'Battery charge', min: 1, max: 100, default: 100 }),
    health: f.percent({
      label: 'Battery health',
      min: 30,
      max: 100,
      default: 100,
      advanced: true,
      help: 'Remaining capacity compared with new.',
    }),
    extra: f.percent({
      label: 'Extra use for wind, cold, or speed',
      min: -50,
      max: 300,
      default: 0,
      advanced: true,
    }),
    known: f.optional(
      f.number({
        label: 'Your measured consumption',
        ...per('Wh/km', 'Wh/mi'),
        min: 1,
        max: 150,
        advanced: true,
        help: 'Replaces the estimate for the chosen level.',
      }),
    ),
  },
  outputs: {
    range: f.number({ label: 'Estimated range', ...per('km', 'mi'), decimals: 0 }),
    oneWay: f.number({
      label: 'Turnaround distance',
      ...per('km', 'mi'),
      decimals: 0,
      help: 'Half the range, for an out-and-back ride.',
    }),
    consumption: f.number({ label: 'Consumption', ...per('Wh/km', 'Wh/mi'), decimals: 1 }),
    usable: f.number({ label: 'Usable energy', unit: 'Wh', decimals: 0 }),
    levels: f.table({
      label: 'Every assist level',
      columns: {
        name: f.text({ label: 'Level' }),
        use: f.number({ label: 'Consumption', ...per('Wh/km', 'Wh/mi'), decimals: 1 }),
        dist: f.number({ label: 'Range', ...per('km', 'mi'), decimals: 0 }),
      },
    }),
  },
  compute: ({ battery, level, units, climb, mass, charge, health, extra, known }) => {
    const metric = units === 'metric';
    const dU = metric ? 1 : KM_PER_MI;
    const kg = metric ? mass : mass * KG_PER_LB;
    const mPerKm = metric ? climb / 10 : (climb * 0.3048) / (10 * KM_PER_MI);
    check(mPerKm <= 100, 'That is more than a 10% average climb.', 'climb');
    const usable = (battery * charge * health) / 10000;
    const lift = (kg * 9.80665 * mPerKm) / 3600 / 0.75;
    const use = (l: L) => {
      const [, base, a] = LEVELS[l];
      return (base * (1 + extra / 100) + (lift * a) / (1 + a)) * dU;
    };
    const c = known ?? use(level);
    return {
      range: usable / c,
      oneWay: usable / c / 2,
      consumption: c,
      usable,
      levels: (Object.keys(LEVELS) as L[]).map((l) => ({
        name: LEVELS[l][0],
        use: use(l),
        dist: usable / use(l),
      })),
    };
  },
  examples: [
    {
      title: '500 Wh on flat roads',
      inputs: { battery: 500 },
      outputs: { range: 70, levels: [{ dist: 96 }, { dist: 70 }, { dist: 55 }, { dist: 45 }] },
    },
    {
      title: 'Hilly ride in Sport',
      inputs: { battery: 625, level: 'sport', climb: 150, mass: 110 },
      outputs: { consumption: 12.68668076, range: 49.26426478 },
    },
    {
      title: 'Imperial units, partly charged',
      inputs: { battery: 672, level: 'eco', units: 'imperial', climb: 300, charge: 80, health: 90 },
      outputs: { usable: 483.84, range: 51.86452189 },
    },
    {
      title: 'Measured consumption',
      inputs: { battery: 500, known: 12.5 },
      outputs: { range: 40, oneWay: 20 },
    },
  ],
});
