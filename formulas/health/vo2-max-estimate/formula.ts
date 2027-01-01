import { check, defineFormula, f } from 'formulast';
import { bodyKg, KG_PER_LB, mass, massUnits } from '../_shared/body';
import { readTime } from '../_shared/time';

function need<T>(v: T | null, what: string, field: string): T {
  check(v !== null, `This test needs ${what}.`, field);
  return v;
}

export default defineFormula({
  title: 'VO2 max estimate',
  summary: 'Estimates aerobic fitness from a timed run, a brisk walk, or your heart rates.',
  about:
    'VO2 max is the most oxygen your body can use during hard exercise, per kilogram each minute. Field tests estimate it without a lab. The Cooper test measures how far you run in 12 minutes, and the 1.5-mile test times a fixed distance. The Rockport test is a brisk one-mile walk, developed in adults aged 30 to 69. The heart rate ratio needs no workout but is the least reliable. Estimates are often off by several points, so compare results from the same test over time.',
  tags: [
    'vo2max',
    'vo2 max',
    'aerobic fitness',
    'cooper test',
    'rockport',
    'cardio',
    'running',
    'endurance',
    'what is my vo2 max',
  ],
  equation:
    'Cooper = 22.351 × km in 12 min − 11.288\n1.5-mile run = 483 ÷ minutes + 3.5\nRockport = 132.853 − 0.0769 × lb − 0.3877 × age + 6.315 (men) − 3.2649 × minutes − 0.1565 × finish heart rate\nHeart rate ratio = 15.3 × maximum ÷ resting',
  sources: [
    {
      title: 'Cooper (1968), A means of assessing maximal oxygen intake, JAMA 203(3)',
      url: 'https://doi.org/10.1001/jama.1968.03140030033008',
    },
    {
      title:
        'Kline et al. (1987), Estimation of VO2max from a one-mile track walk, Med Sci Sports Exerc 19(3)',
    },
    {
      title: 'Uth et al. (2004), Estimation of VO2max from the ratio between HRmax and HRrest',
      url: 'https://doi.org/10.1007/s00421-003-0988-y',
    },
    {
      title:
        'American College of Sports Medicine, ACSM’s Guidelines for Exercise Testing and Prescription',
    },
  ],
  caution:
    'A rough fitness estimate. All-out running tests are demanding, so check with a doctor first if you have heart or lung concerns.',
  inputs: {
    test: f.choice({
      label: 'Test',
      default: 'cooper',
      options: {
        cooper: 'Cooper 12-minute run',
        run: '1.5-mile (2.4 km) run',
        rockport: 'Rockport 1-mile walk',
        ratio: 'Heart rate ratio',
      },
    }),
    meters: f.optional(
      f.number({
        label: 'Distance in 12 minutes',
        unit: 'm',
        min: 1000,
        max: 5000,
        when: { test: 'cooper' },
      }),
    ),
    time: f.optional(
      f.text({
        label: 'Finish time',
        maxLength: 12,
        help: 'mm:ss.',
        when: { test: ['run', 'rockport'] },
      }),
    ),
    heartRate: f.optional(
      f.number({
        label: 'Heart rate at the finish',
        unit: 'bpm',
        min: 60,
        max: 230,
        when: { test: ['rockport', 'ratio'] },
        follows: { test: { ratio: { label: 'Maximum heart rate' } } },
      }),
    ),
    resting: f.optional(
      f.number({
        label: 'Resting heart rate',
        unit: 'bpm',
        min: 30,
        max: 120,
        when: { test: 'ratio' },
      }),
    ),
    age: f.optional(
      f.integer({
        label: 'Age',
        unit: 'years',
        min: 18,
        max: 90,
        when: { test: 'rockport' },
      }),
    ),
    sex: f.optional(
      f.choice({
        label: 'Sex used by the equation',
        when: { test: 'rockport' },
        options: { female: 'Female', male: 'Male' },
      }),
    ),
    units: massUnits({ test: 'rockport' }),
    weight: f.optional(
      f.number({
        label: 'Body weight',
        ...mass,
        min: 30,
        max: 660,
        when: { test: 'rockport' },
      }),
    ),
  },
  outputs: {
    vo2max: f.number({ label: 'Estimated VO2 max', unit: 'mL/kg/min', decimals: 1 }),
    mets: f.number({ label: 'Peak capacity', unit: 'MET', decimals: 1 }),
    basis: f.text({ label: 'Based on' }),
  },
  compute: (i) => {
    const minutes = () =>
      readTime(need(i.time?.trim() || null, 'a finish time', 'time'), 'time', 'the time') / 60;
    let v: number;
    let basis: string;
    if (i.test === 'cooper') {
      v = 22.351 * (need(i.meters, 'the distance covered', 'meters') / 1000) - 11.288;
      basis = 'Cooper 12-minute run';
    } else if (i.test === 'run') {
      const t = minutes();
      check(t >= 6 && t <= 40, 'Enter a 1.5-mile time between 6 and 40 minutes.', 'time');
      v = 483 / t + 3.5;
      basis = '1.5-mile run';
    } else if (i.test === 'rockport') {
      const t = minutes();
      check(t >= 8 && t <= 30, 'Enter a one-mile walk time between 8 and 30 minutes.', 'time');
      const hr = need(i.heartRate, 'your heart rate at the finish', 'heartRate');
      const age = need(i.age, 'your age', 'age');
      const sex = need(i.sex, 'a sex for the equation', 'sex');
      const lb = bodyKg(need(i.weight, 'your weight', 'weight'), i.units === 'kg') / KG_PER_LB;
      v =
        132.853 -
        0.0769 * lb -
        0.3877 * age +
        (sex === 'male' ? 6.315 : 0) -
        3.2649 * t -
        0.1565 * hr;
      basis = 'Rockport one-mile walk';
    } else {
      const max = need(i.heartRate, 'your maximum heart rate', 'heartRate');
      const rest = need(i.resting, 'your resting heart rate', 'resting');
      check(max > rest, 'Maximum heart rate must be above resting heart rate.', 'heartRate');
      v = (15.3 * max) / rest;
      basis = 'Heart rate ratio';
    }
    check(v >= 5 && v <= 100, 'These values give an implausible result. Check the inputs.');
    return { vo2max: v, mets: v / 3.5, basis };
  },
  examples: [
    {
      title: '2,400 m in 12 minutes',
      inputs: { meters: 2400 },
      outputs: { vo2max: 42.354, mets: 12.101 },
      tolerance: 0.001,
    },
    {
      title: '1.5 miles in 12 minutes',
      inputs: { test: 'run', time: '12:00' },
      outputs: { vo2max: 43.75 },
    },
    {
      title: 'Rockport walk',
      inputs: {
        test: 'rockport',
        time: '13:30',
        heartRate: 145,
        age: 30,
        sex: 'female',
        weight: 70,
      },
      outputs: { vo2max: 42.586 },
      tolerance: 0.001,
    },
    {
      title: 'Rockport walk in pounds',
      inputs: {
        test: 'rockport',
        time: '13:30',
        heartRate: 145,
        age: 30,
        sex: 'female',
        units: 'lb',
        weight: 155.5,
      },
      outputs: { vo2max: 42.495 },
      tolerance: 0.001,
    },
    {
      title: 'Heart rate ratio',
      inputs: { test: 'ratio', heartRate: 190, resting: 60 },
      outputs: { vo2max: 48.45 },
    },
  ],
  refusals: [{ inputs: { test: 'run' }, message: 'finish time' }],
});
