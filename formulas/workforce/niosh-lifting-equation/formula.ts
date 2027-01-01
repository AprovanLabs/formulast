import { check, defineFormula, f } from 'formulast';
import { num } from '../_shared/common';

const FREQ = [0.2, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
/** Table 5 multipliers for V at or above 75 cm, and how many rows apply below it. */
const FM = {
  short: {
    low: 14,
    v: [
      1, 0.97, 0.94, 0.91, 0.88, 0.84, 0.8, 0.75, 0.7, 0.6, 0.52, 0.45, 0.41, 0.37, 0.34, 0.31,
      0.28,
    ],
  },
  moderate: {
    low: 12,
    v: [0.95, 0.92, 0.88, 0.84, 0.79, 0.72, 0.6, 0.5, 0.42, 0.35, 0.3, 0.26, 0.23, 0.21],
  },
  long: { low: 10, v: [0.85, 0.81, 0.75, 0.65, 0.55, 0.45, 0.35, 0.27, 0.22, 0.18, 0.15, 0.13] },
};
const UNITS = {
  metric: { lc: 23, h: 25, hMax: 63, v: 75, vk: 0.003, vMax: 175, d: 25, dk: 4.5 },
  us: { lc: 51, h: 10, hMax: 25, v: 30, vk: 0.0075, vMax: 70, d: 10, dk: 1.8 },
};
const GRIP = { good: 'Good', fair: 'Fair', poor: 'Poor' };

function fm(freq: number, duration: keyof typeof FM, low: boolean) {
  const t = FM[duration];
  const n = low ? t.low : t.v.length;
  if (freq <= FREQ[0]) return t.v[0];
  if (freq > FREQ[n - 1]) return 0;
  let i = 1;
  while (FREQ[i] < freq) i++;
  const w = (freq - FREQ[i - 1]) / (FREQ[i] - FREQ[i - 1]);
  return t.v[i - 1] + w * (t.v[i] - t.v[i - 1]);
}

const len = { units: { us: { unit: 'in', max: 120 } } };
const mass = { units: { us: { unit: 'lb' } } };
const dist = (label: string, help?: string) =>
  f.number({ label, help, unit: 'cm', min: 0, max: 300, follows: len });
const weight = (label: string) => f.number({ label, unit: 'kg', decimals: 1, follows: mass });
const angle = (label: string) => ({ label, unit: '°', min: 0, max: 180, default: 0 });

const NAMES = [
  'Horizontal reach',
  'Vertical height',
  'Travel distance',
  'Asymmetry',
  'Frequency',
  'Coupling',
];

export default defineFormula({
  title: 'NIOSH lifting equation',
  summary: 'Estimates the recommended weight limit and lifting index for a two-handed manual lift.',
  about:
    'The revised NIOSH equation starts from 23 kg (51 lb) under ideal conditions and reduces it for reach, hand height, travel distance, twisting, lifting rate, and grip. Measure horizontal distance from the midpoint between the ankles to the hands, and height from the floor to the hands. If the load must be placed carefully, the destination is assessed too and the lower limit governs. A lifting index above 1 signals increased risk for some workers, and above 3 for nearly all. Multipliers are computed exactly, so results can differ slightly from the manual’s rounded examples. It covers one repeated task and doesn’t apply to one-handed, seated, or kneeling lifts, unstable loads, or shifts over 8 hours.',
  tags: [
    'niosh',
    'lifting index',
    'recommended weight limit',
    'rwl',
    'manual handling',
    'ergonomics',
    'safety',
    'how much weight can i lift',
  ],
  equation:
    'RWL = LC × HM × VM × DM × AM × FM × CM\nLI = load ÷ RWL\nmetric: LC = 23 kg, HM = 25/H, VM = 1 − 0.003|V − 75|, DM = 0.82 + 4.5/D\nUS: LC = 51 lb, HM = 10/H, VM = 1 − 0.0075|V − 30|, DM = 0.82 + 1.8/D\nAM = 1 − 0.0032A; FM and CM from NIOSH tables 5 and 7',
  sources: [
    {
      title:
        'Waters, Putz-Anderson, and Garg, Applications Manual for the Revised NIOSH Lifting Equation, NIOSH 94-110 (revised 2021)',
      url: 'https://doi.org/10.26616/NIOSHPUB94110revised092021',
    },
  ],
  caution:
    'A screening tool for healthy adult workers. It can’t predict an individual’s risk and doesn’t replace an assessment by a qualified ergonomist.',
  inputs: {
    units: f.choice({ label: 'Units', options: { metric: 'Metric', us: 'US' }, default: 'metric' }),
    load: f.number({
      label: 'Load weight',
      unit: 'kg',
      min: 0.1,
      max: 500,
      follows: { units: { us: { unit: 'lb', max: 1000 } } },
    }),
    h: dist('Horizontal distance at origin', 'From the midpoint between the ankles to the hands.'),
    v: dist('Hand height at origin'),
    vEnd: dist('Hand height at destination'),
    a: f.number(angle('Asymmetry angle at origin')),
    freq: f.number({
      label: 'Lifts per minute',
      help: 'Averaged over 15 minutes.',
      min: 0,
      max: 30,
      default: 1,
    }),
    duration: f.choice({
      label: 'Lifting duration',
      options: { short: '1 hour or less', moderate: '1 to 2 hours', long: '2 to 8 hours' },
      default: 'short',
    }),
    grip: f.choice({ label: 'Grip quality', options: GRIP, default: 'fair' }),
    control: f.boolean({ label: 'Careful placement needed at destination', default: false }),
    hEnd: f.optional(
      f.number({
        label: 'Horizontal distance at destination',
        unit: 'cm',
        min: 0,
        max: 300,
        follows: len,
        when: { control: true },
      }),
    ),
    aEnd: f.number({ ...angle('Asymmetry angle at destination'), when: { control: true } }),
    gripEnd: f.choice({
      label: 'Grip quality at destination',
      options: { same: 'Same as origin', ...GRIP },
      default: 'same',
      when: { control: true },
    }),
  },
  outputs: {
    rwl: weight('Recommended weight limit'),
    li: f.optional(num('Lifting index', 2)),
    risk: f.text({ label: 'Assessment' }),
    weakest: f.optional(f.text({ label: 'Largest reduction' })),
    rwlStart: f.optional(weight('Limit at origin')),
    rwlEnd: f.optional(weight('Limit at destination')),
    travel: f.number({
      label: 'Vertical travel',
      unit: 'cm',
      decimals: 1,
      follows: { units: { us: { unit: 'in' } } },
    }),
    multipliers: f.table({
      label: 'Multipliers',
      columns: {
        factor: f.text({ label: 'Factor' }),
        origin: num('Origin', 2),
        destination: f.optional(num('Destination', 2)),
      },
    }),
  },
  compute: (i) => {
    const u = UNITS[i.units];
    const travel = Math.abs(i.vEnd - i.v);
    const dm = travel > u.vMax ? 0 : 0.82 + u.dk / Math.max(travel, u.d);
    const freqM = fm(i.freq, i.duration, i.v < u.v);
    const at = (h: number, v: number, a: number, grip: keyof typeof GRIP) => {
      const m = [
        h > u.hMax ? 0 : u.h / Math.max(h, u.h),
        v > u.vMax ? 0 : 1 - u.vk * Math.abs(v - u.v),
        dm,
        a > 135 ? 0 : 1 - 0.0032 * a,
        freqM,
        grip === 'good' ? 1 : grip === 'poor' ? 0.9 : v < u.v ? 0.95 : 1,
      ];
      return { m, rwl: m.reduce((p, x) => p * x, u.lc) };
    };
    const start = at(i.h, i.v, i.a, i.grip);
    let end: typeof start | null = null;
    if (i.control) {
      check(i.hEnd !== null, 'Enter the horizontal distance at the destination.', 'hEnd');
      end = at(i.hEnd, i.vEnd, i.aEnd, i.gripEnd === 'same' ? i.grip : i.gripEnd);
    }
    const worst = end && end.rwl < start.rwl ? end : start;
    const rwl = worst.rwl;
    const li = rwl > 0 ? i.load / rwl : null;
    const low = Math.min(...worst.m);
    return {
      rwl,
      li,
      risk:
        li === null
          ? 'Outside the limits of the equation; redesign the task'
          : li <= 1
            ? 'Within the recommended limit'
            : li <= 3
              ? 'Increased risk for some workers'
              : 'High risk for nearly all workers',
      weakest: low < 1 - 1e-9 ? NAMES[worst.m.indexOf(low)] : null,
      rwlStart: end ? start.rwl : null,
      rwlEnd: end ? end.rwl : null,
      travel,
      multipliers: NAMES.map((factor, k) => ({
        factor,
        origin: start.m[k],
        destination: end ? end.m[k] : null,
      })),
    };
  },
  examples: [
    {
      title: 'Boxes from a pallet over a full shift',
      inputs: {
        load: 15,
        h: 40,
        v: 50,
        vEnd: 100,
        a: 30,
        freq: 2.4,
        duration: 'long',
        grip: 'poor',
      },
      outputs: { rwl: 6.005259, li: 2.497811, weakest: 'Frequency', travel: 50 },
    },
    {
      title: 'Ideal lift',
      inputs: { load: 20, h: 20, v: 75, vEnd: 75, freq: 0.1, grip: 'good' },
      outputs: { rwl: 23, weakest: null, risk: 'Within the recommended limit' },
    },
    {
      title: 'Package inspection with careful placement',
      inputs: { units: 'us', load: 26, h: 10, v: 22, vEnd: 59, freq: 3, control: true, hEnd: 20 },
      outputs: { rwlStart: 34.813562, rwlEnd: 15.252862, rwl: 15.252862, li: 1.704598 },
    },
    {
      title: 'Redesigned dish-washing lift',
      inputs: {
        units: 'us',
        load: 20,
        h: 20,
        v: 30,
        vEnd: 30,
        freq: 5,
        grip: 'good',
        control: true,
        hEnd: 20,
      },
      outputs: { rwl: 20.4 },
    },
    {
      title: 'Twisting lift all shift',
      inputs: { units: 'us', load: 25, h: 14, v: 24, vEnd: 40, a: 90, freq: 1, duration: 'long' },
      outputs: { rwl: 16.457324, li: 1.519081 },
    },
    {
      title: 'Too frequent for a low, long lift',
      inputs: { load: 5, h: 30, v: 60, vEnd: 90, freq: 9, duration: 'long' },
      outputs: { rwl: 0, li: null, weakest: 'Frequency' },
    },
  ],
  refusals: [
    { inputs: { load: 10, h: 30, v: 70, vEnd: 90, control: true }, message: 'at the destination' },
  ],
});
