import { check, defineFormula, f } from 'formulast';
import { numbers, pairUp } from '../_shared/evalkit';

export default defineFormula({
  title: 'Calibration error',
  summary: 'Measures how well predicted probabilities match outcomes, with a reliability curve.',
  about:
    'A calibrated model is right about 80% of the time when it says 80%. Expected calibration error groups predictions into bins and averages the gap between confidence and the observed rate, weighted by bin size. Maximum calibration error is the worst single gap. The Brier score and log loss also reward predictions that separate the classes. Enter either the confidence in each top prediction with whether it was correct, or the probability of a binary event with whether it happened. Results shift with the number of bins and are noisy for small samples.',
  tags: [
    'expected calibration error',
    'ece',
    'brier score',
    'reliability diagram',
    'calibration',
    'log loss',
    'model confidence',
    'is my model calibrated',
  ],
  equation:
    'ECE = Σ_b (n_b ÷ N) · |accuracy_b − confidence_b|\nMCE = max_b |accuracy_b − confidence_b|\nBrier = (1 ÷ N) Σ (p − y)²',
  sources: [
    {
      title: 'Guo et al., On Calibration of Modern Neural Networks (2017)',
      url: 'https://arxiv.org/abs/1706.04599',
    },
    {
      title: 'Nixon et al., Measuring Calibration in Deep Learning (2019)',
      url: 'https://arxiv.org/abs/1904.01685',
    },
  ],
  inputs: {
    probs: numbers('Predicted probabilities', {
      min: 2,
      max: 1000,
      hi: 1,
      help: 'Between 0 and 1.',
    }),
    outcomes: numbers('Outcomes', {
      min: 2,
      max: 1000,
      hi: 1,
      whole: true,
      help: '1 if correct or happened, 0 otherwise.',
    }),
    bins: f.integer({ label: 'Bins', min: 2, max: 50, default: 10 }),
    scheme: f.choice({
      label: 'Binning',
      default: 'width',
      options: { width: 'Equal width', mass: 'Equal count' },
    }),
  },
  outputs: {
    ece: f.percent({ label: 'Expected calibration error', decimals: 2 }),
    mce: f.percent({ label: 'Maximum calibration error', decimals: 2 }),
    brier: f.number({ label: 'Brier score', decimals: 4 }),
    logLoss: f.number({
      label: 'Log loss',
      decimals: 4,
      help: 'Probabilities are clipped 1e-15 away from 0 and 1.',
    }),
    meanProb: f.percent({ label: 'Average prediction', decimals: 1 }),
    rate: f.percent({ label: 'Observed rate', decimals: 1 }),
    gap: f.number({
      label: 'Average prediction minus observed rate',
      unit: 'points',
      decimals: 1,
      help: 'Positive means predictions run high.',
    }),
    curve: f.table({
      label: 'Reliability by bin',
      columns: {
        conf: f.percent({ label: 'Mean prediction', decimals: 1 }),
        acc: f.percent({ label: 'Observed', decimals: 1 }),
        perfect: f.percent({ label: 'Perfect calibration', decimals: 1 }),
        count: f.integer({ label: 'Count' }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'conf',
    y: ['acc', 'perfect'],
    title: 'Reliability curve',
  },
  compute: ({ probs, outcomes, bins, scheme }) => {
    pairUp(probs, outcomes, 'outcomes');
    const n = probs.length;
    check(scheme === 'width' || bins <= n, 'Use no more bins than predictions.', 'bins');
    const cnt = new Array<number>(bins).fill(0);
    const sp = new Array<number>(bins).fill(0);
    const sy = new Array<number>(bins).fill(0);
    const add = (b: number, j: number) => {
      cnt[b]++;
      sp[b] += probs[j];
      sy[b] += outcomes[j];
    };
    if (scheme === 'width') {
      // Bins are (a, b], with 0 in the first.
      for (let j = 0; j < n; j++)
        add(Math.min(bins - 1, Math.max(0, Math.ceil(probs[j] * bins - 1e-9) - 1)), j);
    } else {
      const order = probs.map((_, j) => j).sort((a, b) => probs[a] - probs[b] || a - b);
      for (let r = 0; r < n; r++) add(Math.floor((r * bins) / n), order[r]);
    }
    let brier = 0,
      loss = 0,
      tp = 0,
      ty = 0;
    for (let j = 0; j < n; j++) {
      const p = probs[j];
      const y = outcomes[j];
      brier += (p - y) ** 2;
      const q = Math.min(1 - 1e-15, Math.max(1e-15, p));
      loss -= Math.log(y ? q : 1 - q);
      tp += p;
      ty += y;
    }
    let ece = 0,
      mce = 0;
    const curve = [];
    for (let b = 0; b < bins; b++) {
      if (!cnt[b]) continue;
      const d = Math.abs(sp[b] - sy[b]) / cnt[b];
      ece += (d * cnt[b]) / n;
      mce = Math.max(mce, d);
      const conf = (sp[b] / cnt[b]) * 100;
      curve.push({ conf, acc: (sy[b] / cnt[b]) * 100, perfect: conf, count: cnt[b] });
    }
    return {
      ece: ece * 100,
      mce: mce * 100,
      brier: brier / n,
      logLoss: loss / n,
      meanProb: (tp / n) * 100,
      rate: (ty / n) * 100,
      gap: ((tp - ty) / n) * 100,
      curve,
    };
  },
  examples: [
    {
      title: 'Overconfident classifier',
      inputs: {
        probs: [
          0.64, 0.89, 0.78, 0.26, 0.33, 0.87, 0.05, 0.82, 0.8, 0.49, 0.33, 0.31, 0.29, 0.47, 0.52,
          0.57, 0.99, 0.8, 0.63, 0.98, 0.25, 0.2, 0.63, 0.09, 0.08, 0.53, 0.49, 0.91, 0.64, 0.53,
          0.52, 0.28, 0.06, 0.23, 0.7, 0.24, 0.4, 0.05, 0.83, 0.2,
        ],
        outcomes: [
          1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1,
          0, 0, 0, 0, 1, 0, 0, 0, 1, 1,
        ],
        bins: 5,
      },
      outputs: { ece: 13.05, mce: 32.71428571, brier: 0.199475, logLoss: 0.6402428 },
    },
    {
      title: 'Four predictions',
      inputs: { probs: [0.1, 0.2, 0.4, 0.8], outcomes: [0, 0, 1, 1] },
      outputs: { ece: 27.5, mce: 60, brier: 0.1125, logLoss: 0.3669845875 },
    },
    {
      title: 'Equal-count bins',
      inputs: {
        probs: [
          0.6, 0.96, 0.78, 0.59, 0.94, 0.82, 0.78, 0.69, 0.71, 0.62, 0.52, 0.94, 0.73, 0.77, 0.66,
          0.88, 0.51, 0.69, 0.52, 0.56, 0.98, 0.83, 0.71, 0.76, 0.94, 0.67, 0.8, 0.84, 0.68, 0.76,
        ],
        outcomes: [
          0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0,
        ],
        bins: 5,
        scheme: 'mass',
      },
      outputs: { ece: 8.8, mce: 14.16666667, brier: 0.2168733333, logLoss: 0.6319326114 },
    },
  ],
});
