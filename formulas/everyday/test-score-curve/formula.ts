import { check, defineFormula, f, mean, median } from 'formulast';

export default defineFormula({
  title: 'Test score curve',
  summary:
    'Curves a set of test scores by adding points, rescaling, or applying a square-root curve.',
  about:
    'Paste the raw scores and choose how to adjust them. Adding points lifts everyone equally. Scaling multiplies every score, which helps higher scores more. The square-root curve, 10 × √(percent), lifts lower scores the most. Curved scores are capped at the maximum unless you allow extra credit. This adjusts scores directly and does not assign letter grades by rank.',
  tags: [
    'grade curve',
    'curving grades',
    'test scores',
    'bell curve',
    'square root curve',
    'grades',
    'exam',
    'teacher',
    'how to curve test scores',
  ],
  equation:
    'add: curved = raw + points\nscale: curved = raw × target ÷ reference\nsquare root: curved % = 10 × √(raw %)',
  inputs: {
    scores: f.list({
      label: 'Raw scores',
      of: f.number({ label: 'Score', min: 0, max: 100000 }),
      min: 1,
      max: 500,
    }),
    maxScore: f.number({ label: 'Maximum score', min: 1, max: 100000, default: 100 }),
    method: f.choice({
      label: 'Curve method',
      default: 'topToMax',
      options: {
        topToMax: 'Add points so the top score is the maximum',
        add: 'Add a fixed number of points',
        meanAdd: 'Add points to reach a target average',
        scaleTop: 'Scale so the top score is the maximum',
        meanScale: 'Scale to reach a target average',
        sqrt: 'Square-root curve',
      },
    }),
    amount: f.number({
      label: 'Points to add or target average',
      min: -100000,
      max: 100000,
      default: 5,
      help: 'Used by the fixed-points and target-average methods.',
    }),
    cap: f.boolean({ label: 'Cap scores at the maximum', default: true, advanced: true }),
  },
  outputs: {
    curvedMean: f.number({ label: 'Average after curving', decimals: 2 }),
    rawMean: f.number({ label: 'Average before curving', decimals: 2 }),
    adjustment: f.text({ label: 'Adjustment' }),
    curvedMedian: f.number({ label: 'Median after curving', decimals: 2 }),
    lowest: f.number({ label: 'Lowest after curving', decimals: 2 }),
    highest: f.number({ label: 'Highest after curving', decimals: 2 }),
    curved: f.table({
      label: 'Scores',
      max: 500,
      columns: {
        raw: f.number({ label: 'Raw' }),
        curved: f.number({ label: 'Curved', decimals: 2 }),
        change: f.number({ label: 'Change', decimals: 2 }),
      },
    }),
  },
  compute: ({ scores, maxScore, method, amount, cap }) => {
    const top = Math.max(...scores);
    const avg = mean(scores);
    let shift = 0;
    let scale = 1;
    if (method === 'meanAdd' || method === 'meanScale')
      check(
        amount > 0 && amount <= maxScore,
        'Enter a target average above zero and no higher than the maximum score.',
        'amount',
      );
    if (method === 'topToMax') shift = Math.max(0, maxScore - top);
    if (method === 'add') shift = amount;
    if (method === 'meanAdd') shift = amount - avg;
    if (method === 'scaleTop' || method === 'meanScale') {
      check(top > 0, 'Scaling needs at least one score above zero.', 'scores');
      scale = method === 'scaleTop' ? maxScore / top : amount / avg;
    }
    const apply = (s: number) => {
      const v = method === 'sqrt' ? Math.sqrt(s * maxScore) : s * scale + shift;
      return Math.max(0, cap ? Math.min(maxScore, v) : v);
    };
    const out = scores.map(apply);
    const r = (x: number) => String(Math.round(x * 1000) / 1000);
    return {
      curvedMean: mean(out),
      rawMean: avg,
      adjustment:
        method === 'sqrt'
          ? 'Square root of each percentage × 10'
          : method === 'scaleTop' || method === 'meanScale'
            ? `Multiply each score by ${r(scale)}`
            : shift >= 0
              ? `Add ${r(shift)} points`
              : `Subtract ${r(-shift)} points`,
      curvedMedian: median(out),
      lowest: Math.min(...out),
      highest: Math.max(...out),
      curved: scores.map((raw, i) => ({ raw, curved: out[i], change: out[i] - raw })),
    };
  },
  examples: [
    {
      title: 'Lift the top score to 100',
      inputs: { scores: [62, 75, 88, 54, 71, 80, 67] },
      outputs: {
        rawMean: 71,
        curvedMean: 83,
        curvedMedian: 83,
        lowest: 66,
        highest: 100,
        adjustment: 'Add 12 points',
      },
    },
    {
      title: 'Square-root curve',
      inputs: { scores: [36, 64, 81], method: 'sqrt' },
      outputs: { curved: [{ curved: 60 }, { curved: 80 }, { curved: 90 }] },
    },
    {
      title: 'Fixed points with a cap',
      inputs: { scores: [90, 98], method: 'add', amount: 5 },
      outputs: { curved: [{ curved: 95 }, { curved: 100, change: 2 }] },
    },
    {
      title: 'Scale to a target average',
      inputs: { scores: [20, 30, 40], maxScore: 50, method: 'meanScale', amount: 36 },
      outputs: { curvedMean: 36, lowest: 24, highest: 48 },
    },
    {
      title: 'Scale the top score',
      inputs: { scores: [40, 80], method: 'scaleTop' },
      outputs: { lowest: 50, highest: 100 },
    },
  ],
  refusals: [{ inputs: { scores: [0, 0], method: 'scaleTop' }, message: 'above zero' }],
});
