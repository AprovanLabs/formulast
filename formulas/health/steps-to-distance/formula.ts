import { check, defineFormula, f } from 'formulast';
import { hms, KM_PER_MI, per, systemField, toCm } from '../_shared/fitness';

export default defineFormula({
  title: 'Steps to distance',
  summary: 'Converts a step count into walking distance, or a distance into steps.',
  about:
    'Distance is steps times the length of one step, from one heel strike to the next. Without a measurement, step length is estimated as about 41% of height. Pace, terrain, and leg proportions all change it, so for a better figure count your steps over a known distance, such as 20 meters, and divide. Running steps are much longer than walking steps, so enter a measured length for runs. Walking time assumes a steady cadence, and around 100 steps a minute is a moderate pace for adults.',
  tags: [
    'steps to miles',
    'steps to km',
    'how far is 10000 steps',
    'steps in a mile',
    'stride length',
    'step length',
    'walking distance',
    'pedometer',
    'how many steps in a km',
    'walking',
  ],
  equation:
    'distance = steps × step length\nestimated step length = height × 0.415 (men) or 0.413 (women)\ntime = steps ÷ cadence',
  sources: [
    {
      title:
        'Pratama et al. (2012), Smartphone-based pedestrian dead reckoning as an indoor positioning system',
      url: 'https://doi.org/10.1109/ICSEngT.2012.6339316',
    },
    {
      title:
        'Tudor-Locke et al. (2018), How fast is fast enough? Walking cadence as a practical estimate of intensity in adults',
      url: 'https://doi.org/10.1136/bjsports-2017-097628',
    },
  ],
  headline: { mode: { distance: 'stepsOut' } },
  inputs: {
    mode: f.choice({
      label: 'Convert',
      default: 'steps',
      options: { steps: 'Steps to distance', distance: 'Distance to steps' },
    }),
    units: systemField(),
    steps: f.integer({
      label: 'Steps',
      min: 1,
      max: 1000000,
      default: 10000,
      when: { mode: 'steps' },
    }),
    distance: f.number({
      label: 'Distance',
      ...per('km', 'mi'),
      min: 0.01,
      max: 1000,
      default: 5,
      when: { mode: 'distance' },
    }),
    height: f.number({
      label: 'Height',
      unit: 'cm',
      min: 120,
      max: 250,
      default: 175,
      follows: { units: { imperial: { unit: 'in', min: 48, max: 98, default: 69 } } },
    }),
    sex: f.choice({
      label: 'Build for the estimate',
      default: 'average',
      options: { average: 'Average', female: 'Female', male: 'Male' },
    }),
    measured: f.optional(
      f.number({
        label: 'Measured step length',
        ...per('cm', 'in'),
        min: 10,
        max: 250,
        help: 'Optional. Replaces the estimate from height.',
      }),
    ),
    cadence: f.number({
      label: 'Cadence',
      unit: 'steps/min',
      min: 40,
      max: 250,
      default: 100,
      advanced: true,
    }),
  },
  outputs: {
    distanceOut: f.number({ label: 'Distance', ...per('km', 'mi'), decimals: 2 }),
    stepsOut: f.integer({ label: 'Steps' }),
    other: f.number({
      label: 'Distance in miles',
      unit: 'mi',
      decimals: 2,
      follows: { units: { imperial: { label: 'Distance in kilometers', unit: 'km' } } },
    }),
    stepLength: f.number({ label: 'Step length', ...per('cm', 'in'), decimals: 1 }),
    perUnit: f.integer({
      label: 'Steps per kilometer',
      follows: { units: { imperial: { label: 'Steps per mile' } } },
    }),
    time: f.text({ label: 'Walking time' }),
  },
  compute: ({ mode, units, steps, distance, height, sex, measured, cadence }) => {
    const metric = units === 'metric';
    const k = metric ? 1 : 2.54;
    const factor = sex === 'male' ? 0.415 : sex === 'female' ? 0.413 : 0.414;
    const h = toCm(height, units);
    const cm = measured === null ? h * factor : measured * k;
    check(
      cm >= 25 && cm <= 250,
      metric
        ? 'Enter a step length from 25 to 250 cm.'
        : 'Enter a step length from 10 to 98 inches.',
      'measured',
    );
    const unitM = metric ? 1000 : KM_PER_MI * 1000;
    const n = mode === 'steps' ? steps : Math.round((distance * unitM * 100) / cm);
    const m = mode === 'steps' ? (steps * cm) / 100 : distance * unitM;
    return {
      distanceOut: m / unitM,
      stepsOut: n,
      other: metric ? m / (KM_PER_MI * 1000) : m / 1000,
      stepLength: cm / k,
      perUnit: Math.round((unitM * 100) / cm),
      time: hms((n / cadence) * 60),
    };
  },
  examples: [
    {
      title: '10,000 steps',
      inputs: { steps: 10000, height: 175, sex: 'male' },
      outputs: { distanceOut: 7.2625, stepLength: 72.625, perUnit: 1377, time: '1:40:00' },
    },
    {
      title: 'Steps in a 5K walk',
      inputs: { mode: 'distance', distance: 5, height: 165, sex: 'female' },
      outputs: { stepsOut: 7337 },
    },
    {
      title: 'Steps in a mile',
      inputs: { mode: 'distance', units: 'imperial', distance: 1, height: 70, sex: 'male' },
      outputs: { stepsOut: 2181, stepLength: 29.05 },
    },
    {
      title: 'Measured step length',
      inputs: { steps: 8000, height: 170, measured: 75, cadence: 120 },
      outputs: { distanceOut: 6, time: '1:06:40' },
    },
  ],
});
