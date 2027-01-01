import { check, defineFormula, f, quantile, sum } from 'formulast';
import { numbers, pairUp } from '../_shared/evalkit';

export default defineFormula({
  title: 'Data drift',
  summary:
    'Compares a current distribution with a baseline using the population stability index and divergences.',
  about:
    'The population stability index (PSI) tracks whether a feature or model score has shifted since training. Give counts or shares for matching bins, or raw samples to be cut into bins at quantiles of the baseline. A common rule of thumb reads PSI below 0.1 as stable and above 0.25 as a major shift, though small samples and many bins inflate it. Empty bins get a small floor share so the logarithms stay finite. KL divergence is measured from the baseline to the current data. Jensen–Shannon distance and total variation both run from 0 to 1.',
  tags: [
    'population stability index',
    'psi',
    'data drift',
    'model monitoring',
    'kl divergence',
    'jensen-shannon',
    'distribution shift',
    'how to calculate psi',
  ],
  equation:
    'PSI = Σ (c − b) · ln(c ÷ b)\nKL(c ‖ b) = Σ c · ln(c ÷ b)\nJS distance = √(½ KL₂(c ‖ m) + ½ KL₂(b ‖ m)), m = (b + c) ÷ 2\nKL₂(c ‖ m) = Σ c · log₂(c ÷ m)\ntotal variation = ½ Σ |c − b|',
  sources: [
    {
      title: 'Yurdakul, Statistical Properties of Population Stability Index (2018)',
      url: 'https://scholarworks.wmich.edu/dissertations/3208/',
    },
    {
      title: 'Lin, Divergence measures based on the Shannon entropy (1991)',
      url: 'https://doi.org/10.1109/18.61115',
    },
  ],
  inputs: {
    kind: f.choice({
      label: 'Input',
      default: 'bins',
      options: { bins: 'Counts or shares per bin', raw: 'Raw samples' },
    }),
    baseline: numbers('Baseline', { min: 2, max: 1000, lo: -1e12, hi: 1e12 }),
    current: numbers('Current', { min: 2, max: 1000, lo: -1e12, hi: 1e12 }),
    bins: f.integer({ label: 'Bins', min: 2, max: 50, default: 10, when: { kind: 'raw' } }),
    floor: f.number({
      label: 'Floor for empty bins',
      min: 1e-9,
      max: 0.01,
      default: 0.0001,
      advanced: true,
      help: 'Share given to a bin with nothing in it.',
    }),
  },
  outputs: {
    psi: f.number({ label: 'Population stability index', decimals: 4 }),
    verdict: f.text({ label: 'Reading' }),
    kl: f.number({ label: 'KL divergence', unit: 'nats', decimals: 4 }),
    js: f.number({ label: 'Jensen–Shannon distance', decimals: 4 }),
    tv: f.number({ label: 'Total variation distance', decimals: 4 }),
    table: f.table({
      label: 'By bin',
      columns: {
        bin: f.text({ label: 'Bin' }),
        before: f.percent({ label: 'Baseline', decimals: 1 }),
        after: f.percent({ label: 'Current', decimals: 1 }),
        part: f.number({ label: 'PSI contribution', decimals: 4 }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'table',
    x: 'bin',
    y: ['before', 'after'],
    title: 'Share in each bin',
  },
  compute: ({ kind, baseline, current, bins, floor }) => {
    let b = baseline;
    let c = current;
    let names = baseline.map((_, j) => String(j + 1));
    if (kind === 'bins') {
      pairUp(baseline, current, 'current');
      check(
        baseline.every((v) => v >= 0),
        'Bin counts can’t be negative.',
        'baseline',
      );
      check(
        current.every((v) => v >= 0),
        'Bin counts can’t be negative.',
        'current',
      );
    } else {
      const sorted = baseline.slice().sort((x, y) => x - y);
      const cuts: number[] = [];
      for (let j = 1; j < bins; j++) {
        const q = quantile(sorted, j / bins);
        if (q > sorted[0] && cuts[cuts.length - 1] !== q) cuts.push(q);
      }
      check(cuts.length > 0, 'The baseline needs more varied values to form bins.', 'baseline');
      const count = (xs: number[]) => {
        const out = new Array<number>(cuts.length + 1).fill(0);
        for (const x of xs) {
          let j = 0;
          while (j < cuts.length && x >= cuts[j]) j++;
          out[j]++;
        }
        return out;
      };
      b = count(baseline);
      c = count(current);
      const s = (x: number) => String(Number(x.toPrecision(4)));
      names = [
        `< ${s(cuts[0])}`,
        ...cuts.slice(1).map((q, j) => `${s(cuts[j])}–${s(q)}`),
        `≥ ${s(cuts[cuts.length - 1])}`,
      ];
    }
    const sb = sum(b);
    const sc = sum(c);
    check(sb > 0, 'The baseline is empty.', 'baseline');
    check(sc > 0, 'The current data is empty.', 'current');
    let psi = 0,
      kl = 0,
      js = 0,
      tv = 0;
    const table = b.map((v, j) => {
      const x = v / sb;
      const y = c[j] / sc;
      const xf = x || floor;
      const yf = y || floor;
      const part = (yf - xf) * Math.log(yf / xf);
      psi += part;
      kl += yf * Math.log(yf / xf);
      tv += Math.abs(x - y) / 2;
      const m = (x + y) / 2;
      if (x > 0) js += (x * Math.log2(x / m)) / 2;
      if (y > 0) js += (y * Math.log2(y / m)) / 2;
      return { bin: names[j], before: x * 100, after: y * 100, part };
    });
    return {
      psi,
      verdict: psi < 0.1 ? 'Little or no shift' : psi < 0.25 ? 'Moderate shift' : 'Major shift',
      kl,
      js: Math.sqrt(Math.max(0, js)),
      tv,
      table,
    };
  },
  examples: [
    {
      title: 'Credit score bands',
      inputs: { baseline: [120, 180, 250, 220, 130, 100], current: [80, 140, 230, 250, 170, 130] },
      outputs: {
        psi: 0.05037530218,
        kl: 0.02487157632,
        js: 0.09512886351,
        tv: 0.1,
        verdict: 'Little or no shift',
      },
    },
    {
      title: 'Raw samples in five bins',
      inputs: {
        kind: 'raw',
        baseline: [
          40.2, 61.0, 44.6, 49.5, 42.1, 43.7, 37.2, 62.6, 48.5, 59.7, 50.1, 43.1, 46.7, 44.4, 50.1,
          46.2, 47.0, 36.2, 41.9, 66.5, 43.3, 39.5, 53.4, 64.1, 35.5, 47.9, 43.7, 32.4, 57.3, 49.8,
          50.7, 42.5, 54.5, 44.6, 48.6, 38.9, 37.8, 63.4, 44.9, 52.9, 49.7, 45.6, 44.9, 56.3, 47.0,
          48.5, 50.2, 61.8, 56.8, 53.8, 44.4, 36.2, 59.5, 59.7, 48.6, 55.4, 57.8, 58.3, 59.2, 45.4,
        ],
        current: [
          74.2, 41.0, 66.3, 61.9, 66.5, 78.5, 73.8, 42.3, 35.7, 65.8, 43.8, 55.9, 66.1, 36.3, 30.7,
          59.1, 56.5, 53.1, 56.5, 45.7, 37.8, 54.0, 44.3, 36.3, 62.1, 55.3, 60.9, 44.1, 48.1, 44.0,
          45.4, 58.3, 46.6, 60.3, 60.1, 80.3, 39.3, 66.7, 54.9, 55.8, 38.6, 50.5, 64.9, 55.0, 57.0,
          52.5, 69.9, 55.7, 29.6, 47.7, 32.4, 17.0, 49.6, 72.0, 56.6, 41.9, 44.7, 69.6, 57.9, 56.6,
        ],
        bins: 5,
      },
      outputs: { psi: 0.2878316044, kl: 0.1328702559, js: 0.2244062471, tv: 0.2166666667 },
    },
    {
      title: 'An empty bin',
      inputs: { baseline: [50, 30, 20, 0], current: [40, 30, 20, 10] },
      outputs: {
        psi: 0.7123991075,
        kl: 0.6015181074,
        js: 0.2324129365,
        tv: 0.1,
        verdict: 'Major shift',
      },
    },
  ],
  refusals: [{ inputs: { baseline: [1, -1], current: [1, 1] }, message: 'negative' }],
});
