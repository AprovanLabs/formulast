import { check, defineFormula, f, mean, median, sum } from 'formulast';

/**
 * Finds the shift (or scale) that brings the mean to `target` once scores are
 * held between zero and `limit`. Scores that hit a bound are set aside one at a time.
 */
function fit(scores: number[], target: number, limit: number, scaling: boolean): number {
  const n = scores.length;
  const want = target * n;
  const up = [...scores].sort((a, b) => a - b);
  const solveFor = (left: number, rest: number, k: number) =>
    scaling ? left / rest : (left - rest) / k;
  const value = (s: number, x: number) => (scaling ? s * x : s + x);
  const held = (s: number) => Math.max(0, Math.min(limit, s));
  const plain = solveFor(want, sum(up), n);
  if (value(up[0], plain) >= 0 && value(up[n - 1], plain) <= limit) return plain;
  // Too high after a plain adjustment means the floor is binding; otherwise the cap is.
  const floor = !scaling && mean(up.map((s) => held(s + plain))) > target;
  const order = floor ? up : up.reverse();
  const rest = [0];
  for (let i = n - 1; i >= 0; i--) rest.unshift(rest[0] + order[i]);
  let x = plain;
  for (let i = 0; i < n; i++) {
    if (scaling && order[i] === 0) break;
    x = solveFor(floor ? want : want - i * limit, rest[i], n - i);
    const v = value(order[i], x);
    if (floor ? v >= 0 : v <= limit) break;
  }
  return x;
}

export default defineFormula({
  title: 'Test score curve',
  summary:
    'Curves a set of test scores by adding points, rescaling, or applying a square-root curve.',
  about:
    'Paste the raw scores and choose how to adjust them. Adding points lifts everyone equally. Scaling multiplies every score, which helps higher scores more. The square-root curve, 10 × √(percent), lifts lower scores the most. Curved scores are capped at the maximum unless you allow extra credit. The target-average methods account for that cap, so the average after curving matches the target. This adjusts scores directly and does not assign letter grades by rank.',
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
    'add: curved = raw + points\nscale: curved = raw × target ÷ reference\ncurved = min(max(curved, 0), maximum)\nsquare root: curved % = 10 × √(raw %)',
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
    points: f.number({
      label: 'Points to add',
      min: -100000,
      max: 100000,
      default: 5,
      help: 'Used by the fixed-points method.',
    }),
    target: f.optional(
      f.number({
        label: 'Target average',
        min: 0,
        max: 100000,
        help: 'Needed by the target-average methods.',
      }),
    ),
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
  compute: ({ scores, maxScore, method, points, target, cap }) => {
    const top = Math.max(...scores);
    const avg = mean(scores);
    let shift = 0;
    let scale = 1;
    const limit = cap ? maxScore : Infinity;
    if (method === 'topToMax') shift = Math.max(0, maxScore - top);
    if (method === 'add') shift = points;
    if (method === 'scaleTop' || method === 'meanScale')
      check(top > 0, 'Scaling needs at least one score above zero.', 'scores');
    if (method === 'scaleTop') scale = maxScore / top;
    if (method === 'meanAdd' || method === 'meanScale') {
      check(target !== null, 'Enter the target average for this method.', 'target');
      check(
        target > 0 && target <= maxScore,
        'Enter a target average above zero and no higher than the maximum score.',
        'target',
      );
      if (method === 'meanAdd') shift = fit(scores, target, limit, false);
      else {
        const reach = (maxScore * scores.filter((s) => s > 0).length) / scores.length;
        check(
          !cap || target <= reach * (1 + 1e-12),
          'Scores of zero stay at zero when scaled, so the capped average cannot reach that target. Add points or turn off the cap.',
          'target',
        );
        scale = fit(scores, target, limit, true);
      }
    }
    const apply = (s: number) => {
      const v = method === 'sqrt' ? Math.sqrt(s * maxScore) : s * scale + shift;
      return Math.max(0, Math.min(limit, v));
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
      inputs: { scores: [90, 98], method: 'add', points: 5 },
      outputs: { curved: [{ curved: 95 }, { curved: 100, change: 2 }] },
    },
    {
      title: 'Scale to a target average',
      inputs: { scores: [20, 30, 40], maxScore: 50, method: 'meanScale', target: 36 },
      outputs: { curvedMean: 36, lowest: 24, highest: 48 },
    },
    {
      title: 'Add points to a target despite the cap',
      inputs: { scores: [62, 75, 88, 54, 71, 80, 67], method: 'meanAdd', target: 90 },
      // Two scores capped at 100; the other five total 329 and must total 430.
      outputs: { curvedMean: 90, lowest: 74.2, adjustment: 'Add 20.2 points' },
    },
    {
      title: 'Scale to a target despite the cap',
      inputs: { scores: [40, 60, 90], method: 'meanScale', target: 80 },
      // 90 is capped at 100, so 40 and 60 must total 140.
      outputs: { curvedMean: 80, lowest: 56, adjustment: 'Multiply each score by 1.4' },
    },
    {
      title: 'Lower the average despite the floor',
      inputs: { scores: [10, 50, 90], method: 'meanAdd', target: 30 },
      // 10 is held at 0, so 50 and 90 must total 90.
      outputs: { curvedMean: 30, lowest: 0, adjustment: 'Subtract 25 points' },
    },
    {
      title: 'Scale the top score',
      inputs: { scores: [40, 80], method: 'scaleTop' },
      outputs: { lowest: 50, highest: 100 },
    },
  ],
  refusals: [
    { inputs: { scores: [0, 0], method: 'scaleTop' }, message: 'above zero' },
    { inputs: { scores: [62, 75, 88], method: 'meanAdd' }, message: 'Enter the target average' },
    { inputs: { scores: [62, 75, 88], method: 'meanScale' }, message: 'Enter the target average' },
    {
      inputs: { scores: [0, 50], method: 'meanScale', target: 60 },
      message: 'cannot reach that target',
    },
  ],
});
