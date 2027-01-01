import { defineFormula, f, mean, round } from 'formulast';
import { mass, massUnits } from '../_shared/body';

const METHODS = {
  epley: ['Epley', (w: number, r: number) => w * (1 + r / 30)],
  brzycki: ['Brzycki', (w: number, r: number) => (w * 36) / (37 - r)],
  lombardi: ['Lombardi', (w: number, r: number) => w * r ** 0.1],
  oconner: ["O'Conner", (w: number, r: number) => w * (1 + 0.025 * r)],
} as const;
type Method = keyof typeof METHODS;
const keys = Object.keys(METHODS) as Method[];

const estimate = (m: Method | 'average', w: number, r: number) =>
  r === 1 ? w : m === 'average' ? mean(keys.map((k) => METHODS[k][1](w, r))) : METHODS[m][1](w, r);

export default defineFormula({
  title: 'One-rep max',
  summary: 'Estimates the heaviest weight you could lift once from a set of several reps.',
  about:
    'A hard set taken close to failure says a good deal about your single-rep maximum, without the strain of testing it. Estimates are most dependable from sets of about 3 to 10 reps and drift apart beyond that. The same weight and reps can mean different things for different lifts and lifters. The table lists working weights as shares of the estimate, with the reps the chosen equation expects at each.',
  tags: [
    '1rm',
    'one rep max',
    'epley',
    'brzycki',
    'strength',
    'weightlifting',
    'bench press',
    'squat',
    'deadlift',
    'what is my one rep max',
  ],
  equation:
    'Epley = w × (1 + r ÷ 30)\nBrzycki = w × 36 ÷ (37 − r)\nLombardi = w × r^0.1\nO’Conner = w × (1 + 0.025 × r)\nw = weight lifted, r = reps',
  sources: [
    {
      title:
        'Brzycki (1993), Strength testing: predicting a one-rep max from reps-to-fatigue, JOPERD 64(1)',
    },
    {
      title:
        'LeSuer et al. (1997), The accuracy of prediction equations for estimating 1-RM performance, J Strength Cond Res 11:211–213',
    },
  ],
  caution:
    'An estimate for planning training. Use a spotter or safety bars and build up gradually before attempting heavy lifts.',
  inputs: {
    units: massUnits(),
    weight: f.number({ label: 'Weight lifted', ...mass, min: 1, max: 1500 }),
    reps: f.integer({ label: 'Reps completed', min: 1, max: 20 }),
    method: f.choice({
      label: 'Equation',
      default: 'epley',
      options: {
        epley: 'Epley',
        brzycki: 'Brzycki',
        lombardi: 'Lombardi',
        oconner: "O'Conner",
        average: 'Average of all four',
      },
    }),
  },
  outputs: {
    oneRepMax: f.text({ label: 'Estimated one-rep max' }),
    estimateValue: f.number({ label: 'Exact estimate', ...mass, decimals: 1 }),
    byMethod: f.table({
      label: 'By equation',
      columns: {
        equation: f.text({ label: 'Equation' }),
        value: f.number({ label: 'One-rep max', ...mass, decimals: 1 }),
      },
    }),
    loads: f.table({
      label: 'Working weights',
      columns: {
        share: f.percent({ label: 'Share of max', decimals: 0 }),
        load: f.number({ label: 'Weight', ...mass, decimals: 1 }),
        expectedReps: f.optional(f.integer({ label: 'Typical reps' })),
      },
    }),
  },
  compute: ({ units, weight, reps, method }) => {
    const max = estimate(method, weight, reps);
    const repsAt = (load: number) => {
      let r = 1;
      while (r <= 30 && estimate(method, load, r + 1) <= max + 1e-9) r++;
      return r > 30 ? null : r;
    };
    return {
      oneRepMax: `${round(max, 1)} ${units}`,
      estimateValue: max,
      byMethod: keys.map((k) => ({ equation: METHODS[k][0], value: estimate(k, weight, reps) })),
      loads: [95, 90, 85, 80, 75, 70, 65, 60].map((share) => ({
        share,
        load: (max * share) / 100,
        expectedReps: repsAt((max * share) / 100),
      })),
    };
  },
  examples: [
    {
      title: 'Five reps at 100 kg',
      inputs: { weight: 100, reps: 5 },
      outputs: {
        oneRepMax: '116.7 kg',
        estimateValue: 116.667,
        byMethod: [{ value: 116.667 }, { value: 112.5 }, { value: 117.462 }, { value: 112.5 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Bench press in pounds',
      inputs: { units: 'lb', weight: 225, reps: 8, method: 'brzycki' },
      outputs: {
        oneRepMax: '279.3 lb',
        byMethod: [{ value: 285 }, { value: 279.31 }, { value: 277.007 }, { value: 270 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Ten reps, where Epley meets Brzycki',
      inputs: { weight: 100, reps: 10 },
      outputs: { byMethod: [{ value: 133.333 }, { value: 133.333 }, {}, {}] },
      tolerance: 0.001,
    },
    { title: 'A true single', inputs: { weight: 140, reps: 1 }, outputs: { estimateValue: 140 } },
  ],
});
