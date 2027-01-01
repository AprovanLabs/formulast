import { check, defineFormula, f, formatNumber } from 'formulast';
import {
  acceleration,
  bca,
  costOf,
  jackknife,
  quantileOf,
  Rng,
  resampler,
  type Spec,
  type Stat,
  sorted,
  statistic,
} from './boot';

const MAX_N = 200;
const MAX_B = 5000;
const MIN_B = 300;
/** Draws one run may spend. */
const WORK = 150000;
const BINS = 16;

const STATS: Record<Stat, string> = {
  mean: 'Mean',
  median: 'Median',
  trimmed: 'Trimmed mean',
  stdev: 'Standard deviation',
  percentile: 'Percentile',
  iqr: 'Interquartile range',
  cv: 'Coefficient of variation',
  geometric: 'Geometric mean',
};
const METHODS = { bca: 'BCa', percentile: 'Percentile', basic: 'Basic (reverse percentile)' };

const out = (label: string, help?: string) => f.number({ label, help });
const maybe = (label: string, help?: string) => f.optional(out(label, help));

const show = (v: number) => formatNumber(Number(v.toPrecision(4)));

/** Both bounds to four significant digits, or more when the interval is narrow. */
function span(lo: number, hi: number) {
  const plain = `${show(lo)} to ${show(hi)}`;
  const width = hi - lo;
  const top = Math.max(Math.abs(lo), Math.abs(hi));
  if (!(width > 0)) return plain;
  // The coarser rounding step of the two bounds.
  const mag = Math.floor(Math.log10(top));
  const step = mag - 3;
  const want = Math.floor(Math.log10(width)) - 1;
  if (want >= step) return plain;
  const digits = Math.min(15, mag - want + 1);
  const places = digits - 1 - mag;
  const fine = (v: number) => {
    if (top < 1e-6 || top >= 1e15) return formatNumber(v, { decimals: digits - 1 });
    if (places <= 0) return formatNumber(Math.round(v / 10 ** -places) * 10 ** -places);
    return formatNumber(v, { decimals: Math.min(places, 20) });
  };
  return `${fine(lo)} to ${fine(hi)}`;
}

const orders = [
  42, 18, 65, 23, 120, 37, 29, 54, 210, 31, 46, 27, 88, 35, 19, 61, 44, 150, 33, 26, 72, 39, 58, 24,
  95,
];
const before = [310, 285, 402, 350, 298, 520, 333, 371, 289, 445, 362, 318, 610, 340, 305, 388];
const after = [
  290, 301, 355, 322, 270, 430, 315, 340, 296, 380, 331, 300, 470, 352, 281, 349, 312, 366,
];
const big = (k: number) =>
  Array.from({ length: MAX_N }, (_, i) => 10 + ((i * 7919 + k) % 997) / 10);

export default defineFormula({
  title: 'Bootstrap interval',
  summary:
    'Estimates a confidence interval for a mean, median, spread, or difference between samples by resampling.',
  about:
    'The bootstrap redraws your sample with replacement many times and reads the uncertainty of a statistic from how much it varies. It needs no assumption of normality, which suits skewed data and statistics such as the median. BCa corrects for bias and skew in the resampled values and is usually the best choice; when it can’t be computed, the percentile interval is shown instead. The method assumes independent observations that represent the population. Intervals tend to be too narrow for small samples, and resampling works poorly for extreme percentiles or heavily tied data. The same seed repeats the same result. Large samples get fewer resamples to keep the work bounded.',
  tags: [
    'bootstrap confidence interval',
    'bca interval',
    'resampling',
    'median confidence interval',
    'nonparametric',
    'difference in means',
    'difference in medians',
    'percentile bootstrap',
    'jackknife',
    'how uncertain is my median',
  ],
  equation:
    'Percentile: [θ*(α/2), θ*(1 − α/2)]\nBasic: [2θ̂ − θ*(1 − α/2), 2θ̂ − θ*(α/2)]\nBCa: z₀ = Φ⁻¹(share of θ* below θ̂)\na = Σ U³ ÷ (6 (Σ U²)^(3/2)), U from jackknife values\nadjusted level = Φ(z₀ + (z₀ + z) ÷ (1 − a(z₀ + z)))\nStandard error = standard deviation of θ*',
  sources: [
    {
      title: 'Efron (1987), Better bootstrap confidence intervals, JASA 82',
      url: 'https://doi.org/10.1080/01621459.1987.10478410',
    },
    {
      title: 'Efron and Tibshirani (1993), An Introduction to the Bootstrap, ch. 14–15',
      url: 'https://doi.org/10.1201/9780429246593',
    },
  ],
  inputs: {
    compare: f.choice({
      label: 'Estimate',
      default: 'one',
      options: {
        one: 'One sample',
        difference: 'Difference, A − B',
        ratio: 'Ratio, A ÷ B',
        paired: 'Paired difference, A − B',
      },
    }),
    values: f.list({
      label: 'Sample',
      of: f.number({ label: 'Value', min: -1e12, max: 1e12 }),
      min: 3,
      max: MAX_N,
      follows: {
        compare: {
          difference: { label: 'Sample A' },
          ratio: { label: 'Sample A' },
          paired: { label: 'Sample A' },
        },
      },
    }),
    other: f.list({
      label: 'Sample B',
      of: f.number({ label: 'Value', min: -1e12, max: 1e12 }),
      min: 0,
      max: MAX_N,
      default: [],
      help: 'For paired data, list values in the same order as sample A.',
      when: { compare: ['difference', 'ratio', 'paired'] },
    }),
    statistic: f.choice({ label: 'Statistic', options: STATS, default: 'mean' }),
    percentile: f.percent({
      label: 'Percentile',
      min: 1,
      max: 99,
      default: 90,
      when: { statistic: 'percentile' },
    }),
    trim: f.percent({
      label: 'Trimmed from each end',
      min: 1,
      max: 40,
      default: 10,
      when: { statistic: 'trimmed' },
    }),
    method: f.choice({ label: 'Interval method', options: METHODS, default: 'bca' }),
    level: f.percent({ label: 'Confidence level', min: 50, max: 99.9, default: 95 }),
    resamples: f.integer({
      label: 'Resamples',
      min: MIN_B,
      max: MAX_B,
      default: 2000,
      advanced: true,
    }),
    seed: f.seed(),
  },
  outputs: {
    interval: f.text({ label: 'Confidence interval' }),
    estimate: out('Estimate'),
    lower: out('Lower bound'),
    upper: out('Upper bound'),
    standardError: out('Bootstrap standard error'),
    bias: out('Bootstrap bias', 'Mean of the resampled statistics minus the estimate.'),
    estimateA: maybe('Estimate for A'),
    estimateB: maybe('Estimate for B'),
    used: f.choice({ label: 'Method used', options: METHODS }),
    draws: f.integer({ label: 'Resamples used' }),
    biasCorrection: maybe('Bias correction (z₀)'),
    acceleration: maybe('Acceleration (a)'),
    note: f.optional(f.text({ label: 'Note' })),
    distribution: f.hidden(
      f.table({
        label: 'Distribution of resampled statistics',
        columns: { center: out('Resampled statistic'), count: f.integer({ label: 'Resamples' }) },
      }),
    ),
  },
  chart: {
    type: 'line',
    title: 'Distribution of resampled statistics',
    table: 'distribution',
    x: 'center',
    y: ['count'],
    lines: [
      { x: 'lower', label: 'Lower' },
      { x: 'upper', label: 'Upper' },
    ],
  },
  compute: (inp) => {
    const { compare, values, other, method, level, resamples, seed } = inp;
    const stat = inp.statistic as Stat;
    const spec: Spec = { stat, p: (stat === 'trimmed' ? inp.trim : inp.percentile) / 100 };
    const two = compare === 'difference' || compare === 'ratio';
    if (compare !== 'one')
      check(other.length >= 3, 'Enter at least 3 values for sample B.', 'other');
    if (compare === 'paired')
      check(
        other.length === values.length,
        `Paired samples need the same length. A has ${values.length} values and B has ${other.length}.`,
        'other',
      );

    const a = sorted(compare === 'paired' ? values.map((v, i) => v - other[i]) : values);
    const b = two ? sorted(other) : null;
    const groups: [Float64Array, string][] = b
      ? [
          [a, 'values'],
          [b, 'other'],
        ]
      : [[a, 'values']];
    for (const [g, field] of groups) {
      if (stat === 'geometric')
        check(g[0] > 0, 'The geometric mean needs every value above zero.', field);
      if (stat === 'cv')
        check(
          g[0] >= 0 && g[g.length - 1] > 0,
          'The coefficient of variation needs values of zero or more, with some above zero.',
          field,
        );
    }

    const ta = statistic(a, spec);
    const tb = b ? statistic(b, spec) : 0;
    if (compare === 'ratio')
      check(tb !== 0, 'The statistic for sample B is zero, so the ratio is undefined.', 'other');
    const join =
      compare === 'ratio' ? (x: number, y: number) => x / y : (x: number, y: number) => x - y;
    const theta = b ? join(ta, tb) : ta;

    const cost = costOf(a.length, spec) + (b ? costOf(b.length, spec) : 0);
    const B = Math.min(resamples, Math.max(MIN_B, Math.floor(WORK / cost)));
    const notes: string[] = [];
    if (B < resamples)
      notes.push(`Used ${B} resamples to keep the work for samples this large bounded.`);

    const undefinedIn =
      'The statistic is undefined in some resamples. Try a difference or another statistic.';
    if (stat === 'cv')
      for (const [g] of groups) {
        // Decide from the exact chance of drawing only zeros, so the outcome doesn't hinge on the seed.
        let zeros = 0;
        while (g[zeros] === 0) zeros++;
        check(
          -Math.expm1(B * Math.log1p(-((zeros / g.length) ** g.length))) < 0.01,
          undefinedIn,
          'statistic',
        );
      }

    const rng = new Rng(seed);
    const ra = resampler(a, spec, rng);
    const rb = b ? resampler(b, spec, rng) : null;
    const dist = new Float64Array(B);
    let total = 0;
    const still = groups.every(([g]) => g[0] === g[g.length - 1]);
    if (still) {
      dist.fill(theta);
      total = theta * B;
    }
    for (let i = still ? B : 0; i < B; i++) {
      const v = rb ? join(ra(), rb()) : ra();
      if (!Number.isFinite(v)) check(false, undefinedIn, 'statistic');
      dist[i] = v;
      total += v;
    }
    dist.sort();
    const avg = total / B;
    let ss = 0;
    for (let i = 0; i < B; i++) ss += (dist[i] - avg) ** 2;
    const constant = dist[0] === dist[B - 1];

    const alpha = (1 - level / 100) / 2;
    let used = method;
    let lo = quantileOf(dist, alpha);
    let hi = quantileOf(dist, 1 - alpha);
    let z0: number | null = null;
    let acc: number | null = null;
    if (method === 'basic') [lo, hi] = [2 * theta - hi, 2 * theta - lo];
    if (method === 'bca' && !constant) {
      const jacks = [jackknife(a, spec).map((v) => (b ? join(v, tb) : v))];
      if (b) jacks.push(jackknife(b, spec).map((v) => join(ta, v)));
      const ac = acceleration(jacks);
      const r = bca(dist, theta, ac, alpha);
      if (r) {
        lo = quantileOf(dist, r.lo);
        hi = quantileOf(dist, r.hi);
        z0 = r.z0;
        acc = ac;
        if (Math.min(r.lo, 1 - r.hi) * B < 5)
          notes.push(
            'The BCa adjustment reaches the far tail of the resamples, so a bound is imprecise.',
          );
      } else {
        used = 'percentile';
        notes.push('BCa is undefined for these data, so this is the percentile interval.');
      }
    }
    if (constant) notes.push('Every resample gave the same value, so the interval has no width.');
    else if (Math.min(a.length, b ? b.length : Infinity) < 10)
      notes.push('With fewer than 10 values, bootstrap intervals are often too narrow.');

    const distribution: { center: number; count: number }[] = [];
    if (!constant) {
      const w = (dist[B - 1] - dist[0]) / BINS;
      for (let i = 0; i < BINS; i++)
        distribution.push({ center: dist[0] + (i + 0.5) * w, count: 0 });
      for (let i = 0; i < B; i++)
        distribution[Math.min(BINS - 1, Math.floor((dist[i] - dist[0]) / w))].count++;
    }

    return {
      interval: span(lo, hi),
      estimate: theta,
      lower: lo,
      upper: hi,
      standardError: constant ? 0 : Math.sqrt(ss / (B - 1)),
      bias: (constant ? dist[0] : avg) - theta,
      estimateA: b ? ta : null,
      estimateB: b ? tb : null,
      used,
      draws: B,
      biasCorrection: z0,
      acceleration: acc,
      note: notes.length ? notes.join(' ') : null,
      distribution,
    };
  },
  checks: {
    'Bounds are in order': (o) => o.lower <= o.upper,
    'The histogram counts every resample': (o) =>
      !o.distribution.length || o.distribution.reduce((t, r) => t + r.count, 0) === o.draws,
    'Standard error is not negative': (o) => o.standardError >= 0,
  },
  probes: [
    { values: big(1), resamples: MAX_B },
    {
      values: big(1),
      other: big(2),
      compare: 'difference',
      statistic: 'trimmed',
      resamples: MAX_B,
    },
    { values: big(1), other: big(2), compare: 'difference', statistic: 'stdev', resamples: MAX_B },
    { values: big(1), other: big(2), compare: 'difference', statistic: 'iqr', resamples: MAX_B },
    { values: big(1), statistic: 'cv', resamples: MAX_B },
    {
      values: big(1).slice(0, 38),
      other: big(2).slice(0, 38),
      compare: 'ratio',
      statistic: 'iqr',
      resamples: MAX_B,
    },
    { values: big(1), statistic: 'geometric', resamples: MAX_B },
  ],
  examples: [
    {
      title: 'Average order value',
      inputs: { values: orders },
      outputs: { estimate: 57.84, used: 'bca' },
      tolerance: 1e-6,
    },
    {
      title: 'Median order value',
      inputs: { values: orders, statistic: 'median', method: 'percentile' },
      outputs: { estimate: 42, lower: 33, upper: 61 },
      tolerance: 6,
    },
    {
      title: '90th percentile order value',
      inputs: { values: orders, statistic: 'percentile', percentile: 90, method: 'percentile' },
      outputs: { estimate: 110 },
      tolerance: 1e-6,
    },
    {
      title: 'Trimmed mean order value',
      inputs: { values: orders, statistic: 'trimmed', trim: 10 },
      outputs: { estimate: 49.952381 },
      tolerance: 1e-5,
    },
    {
      title: 'Change in load time',
      inputs: { compare: 'difference', values: after, other: before },
      outputs: { estimate: -33.708333 },
      tolerance: 1e-5,
    },
    {
      title: 'Ratio of spreads',
      inputs: { compare: 'ratio', values: after, other: before, statistic: 'stdev' },
      outputs: { estimate: 0.578679 },
      tolerance: 1e-5,
    },
    {
      title: 'Paired before and after',
      inputs: { compare: 'paired', values: after.slice(0, 16), other: before, method: 'basic' },
      outputs: { estimate: -34 },
      tolerance: 1e-6,
    },
    {
      title: 'Spread of order values',
      inputs: { values: orders, statistic: 'iqr' },
      outputs: { estimate: 36 },
    },
    {
      title: 'Identical readings',
      inputs: { values: [4, 4, 4, 4] },
      outputs: { interval: '4 to 4', lower: 4, upper: 4, standardError: 0 },
    },
  ],
});
