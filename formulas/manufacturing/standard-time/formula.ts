import { defineFormula, f, mean, stdev } from 'formulast';
import { up } from '../_shared/fields';

const Z = { c90: 1.6448536269514722, c95: 1.959963984540054 };
const out = (label: string) =>
  f.number({ label, unit: 'min', decimals: 3, follows: { unit: { s: { unit: 's' } } } });

export default defineFormula({
  title: 'Standard time from a time study',
  summary:
    'Turns observed cycle times, a performance rating, and allowances into a standard time per unit.',
  about:
    'A stopwatch time study records several cycles of a job. Their average is scaled by a rating of the operator’s pace, where 100% is normal and 110% is brisk, to give normal time. Allowances for personal needs, fatigue, and unavoidable delays are then added. Check which basis your allowances use: a percentage of normal time is added on top, while a percentage of the working day is applied by dividing. With two or more observations, the spread also shows how many cycles are needed to pin the average down to a chosen precision.',
  tags: [
    'standard time',
    'time study',
    'normal time',
    'work measurement',
    'performance rating',
    'pfd allowance',
    'industrial engineering',
  ],
  equation:
    'normal time = average observed time × rating\nstandard time = normal time × (1 + allowance), on normal time\nstandard time = normal time ÷ (1 − allowance), on the working day\ncycles needed = (z × s ÷ (precision × mean))²',
  sources: [
    { title: 'Freivalds and Niebel, Niebel’s Methods, Standards, and Work Design, McGraw-Hill' },
  ],
  inputs: {
    unit: f.choice({
      label: 'Time unit',
      default: 'min',
      options: { min: 'Minutes', s: 'Seconds' },
    }),
    times: f.list({
      label: 'Observed cycle times',
      of: f.number({
        label: 'Time',
        unit: 'min',
        min: 0.001,
        max: 1e6,
        follows: { unit: { s: { unit: 's' } } },
      }),
      min: 1,
      max: 500,
    }),
    rating: f.percent({ label: 'Performance rating', min: 50, max: 200, default: 100 }),
    allowance: f.percent({ label: 'Allowance', min: 0, max: 60, default: 15 }),
    basis: f.choice({
      label: 'Allowance is a share of',
      default: 'normal',
      options: { normal: 'Normal time', day: 'The working day' },
    }),
    shift: f.number({
      label: 'Shift length',
      unit: 'h',
      min: 0.5,
      max: 24,
      default: 8,
      advanced: true,
    }),
    precision: f.percent({
      label: 'Desired precision',
      min: 1,
      max: 50,
      default: 5,
      advanced: true,
    }),
    level: f.choice({
      label: 'Confidence level',
      default: 'c95',
      options: { c90: '90%', c95: '95%' },
      advanced: true,
    }),
  },
  outputs: {
    standard: out('Standard time'),
    observed: out('Average observed time'),
    normal: out('Normal time'),
    perHour: f.number({ label: 'Output per hour', unit: 'units/h', decimals: 2 }),
    perShift: f.integer({ label: 'Output per shift', unit: 'units' }),
    needed: f.optional(f.integer({ label: 'Cycles needed for that precision' })),
    advice: f.optional(f.text({ label: 'Sample check' })),
  },
  compute: ({ unit, times, rating, allowance, basis, shift, precision, level }) => {
    const observed = mean(times);
    const normal = (observed * rating) / 100;
    const standard =
      basis === 'normal' ? normal * (1 + allowance / 100) : normal / (1 - allowance / 100);
    const perHour = (unit === 'min' ? 60 : 3600) / standard;
    const n = times.length;
    const needed =
      n < 2
        ? null
        : Math.max(1, up(((Z[level] * stdev(times)) / ((precision / 100) * observed)) ** 2));
    return {
      standard,
      observed,
      normal,
      perHour,
      perShift: Math.floor(perHour * shift + 1e-9),
      needed,
      advice:
        needed === null
          ? null
          : needed <= n
            ? 'Enough cycles observed'
            : `Observe ${needed - n} more`,
    };
  },
  examples: [
    {
      title: 'Bench assembly',
      inputs: { times: [2.1, 2.3, 2.2, 2.0, 2.4], rating: 110 },
      outputs: {
        standard: 2.783,
        observed: 2.2,
        normal: 2.42,
        perHour: 21.5594682,
        perShift: 172,
        needed: 8,
      },
    },
    {
      title: 'Allowance on the working day',
      inputs: { times: [4.0, 4.4, 4.2], rating: 95, allowance: 12, basis: 'day' },
      outputs: { standard: 4.534090909, normal: 3.99, perHour: 13.23308271 },
    },
    {
      title: 'Single estimate in seconds',
      inputs: { unit: 's', times: [40], allowance: 20 },
      outputs: { standard: 48, perHour: 75, needed: null },
    },
  ],
});
