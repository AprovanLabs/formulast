import { check, defineFormula, f, formatNumber } from 'formulast';
import { out, value } from '../_shared/common';
import { maybe } from '../_shared/inference';

export default defineFormula({
  title: 'Grouped data statistics',
  summary:
    'Estimates the mean, median, quartiles, mode, and spread from a table of frequency bins.',
  about:
    'Use this when data arrive already counted in ranges, such as ages 20–30 and 30–40. The mean and standard deviation treat every observation as sitting at its bin’s midpoint. The median and quartiles interpolate inside the bin that holds them, assuming values are spread evenly there. Enter bins so that each one starts where the previous one ends; for whole-number classes like 10–19 and 20–29, use boundaries such as 9.5–19.5. Open-ended bins need an assumed limit. The mode uses the bin with the most observations per unit of width, and a missing neighbor counts as empty.',
  tags: [
    'grouped data',
    'grouped mean',
    'grouped median',
    'frequency distribution',
    'class interval',
    'grouped standard deviation',
    'histogram',
    'cumulative frequency',
    'mean from frequency table',
  ],
  equation:
    'mean = Σ f·m ÷ N, with m the bin midpoint\nsample variance = Σ f(m − mean)² ÷ (N − 1)\nquantile at p = L + ((pN − F) ÷ f) × w\nmode = L + d₁ ÷ (d₁ + d₂) × w\nL lower bound, w width, F count before the bin, d₁ and d₂ excess over neighbors',
  sources: [
    {
      title: 'OpenStax Introductory Statistics 2e, chapter 2',
      url: 'https://openstax.org/books/introductory-statistics-2e/pages/2-introduction',
    },
  ],
  inputs: {
    bins: f.table({
      label: 'Bins',
      columns: {
        lower: value('From'),
        upper: value('To'),
        frequency: f.integer({ label: 'Frequency', min: 0, max: 1e9 }),
      },
      min: 2,
      max: 100,
    }),
    population: f.boolean({ label: 'These data are the whole population', default: false }),
  },
  outputs: {
    average: out('Mean'),
    median: out('Median'),
    sd: out('Standard deviation'),
    variance: out('Variance'),
    q1: out('First quartile'),
    q3: out('Third quartile'),
    iqr: out('Interquartile range'),
    mode: maybe('Mode', 'Left out when several bins tie for the highest density.'),
    modalClass: f.optional(f.text({ label: 'Modal class' })),
    total: f.integer({ label: 'Total count' }),
    table: f.table({
      label: 'Frequency table',
      columns: {
        bin: f.text({ label: 'Bin' }),
        midpoint: out('Midpoint'),
        frequency: f.integer({ label: 'Frequency' }),
        cumulative: f.integer({ label: 'Cumulative' }),
        share: f.percent({ label: 'Share' }),
      },
    }),
  },
  chart: { type: 'bar', table: 'table', x: 'bin', y: ['frequency'], title: 'Frequency by bin' },
  compute: ({ bins, population }) => {
    const b = bins.slice().sort((p, q) => p.lower - q.lower);
    let N = 0;
    b.forEach((r, i) => {
      check(r.upper > r.lower, 'Each bin must end above where it starts.', 'bins');
      check(
        i === 0 || r.lower >= b[i - 1].upper,
        'Bins overlap. Make each one start at or after the end of the one before.',
        'bins',
      );
      N += r.frequency;
    });
    check(N >= 2, 'Enter a total frequency of at least 2.', 'bins');
    const mid = b.map((r) => (r.lower + r.upper) / 2);
    let average = 0;
    b.forEach((r, i) => {
      average += r.frequency * mid[i];
    });
    average /= N;
    let ss = 0;
    b.forEach((r, i) => {
      ss += r.frequency * (mid[i] - average) ** 2;
    });
    const variance = ss / (population ? N : N - 1);
    const q = (p: number) => {
      const target = p * N;
      let before = 0;
      for (const r of b) {
        if (r.frequency > 0 && before + r.frequency >= target)
          return r.lower + ((target - before) / r.frequency) * (r.upper - r.lower);
        before += r.frequency;
      }
      return b[b.length - 1].upper;
    };
    const label = (r: { lower: number; upper: number }) =>
      `${formatNumber(r.lower)}–${formatNumber(r.upper)}`;
    const dens = b.map((r) => r.frequency / (r.upper - r.lower));
    const top = Math.max(...dens);
    const tied = dens.filter((d) => d >= top * (1 - 1e-12)).length;
    let mode: number | null = null;
    let modalClass: string | null = null;
    if (tied === 1) {
      const i = dens.indexOf(top);
      const r = b[i];
      const d1 = top - (i > 0 && b[i - 1].upper === r.lower ? dens[i - 1] : 0);
      const d2 = top - (i < b.length - 1 && b[i + 1].lower === r.upper ? dens[i + 1] : 0);
      mode = r.lower + (d1 / (d1 + d2)) * (r.upper - r.lower);
      modalClass = label(r);
    }
    let cum = 0;
    const q1 = q(0.25);
    const q3 = q(0.75);
    return {
      average,
      median: q(0.5),
      sd: Math.sqrt(variance),
      variance,
      q1,
      q3,
      iqr: q3 - q1,
      mode,
      modalClass,
      total: N,
      table: b.map((r, i) => {
        cum += r.frequency;
        return {
          bin: label(r),
          midpoint: mid[i],
          frequency: r.frequency,
          cumulative: cum,
          share: (100 * r.frequency) / N,
        };
      }),
    };
  },
  examples: [
    {
      title: 'Ages of club members',
      inputs: {
        bins: [
          { lower: 10, upper: 20, frequency: 5 },
          { lower: 20, upper: 30, frequency: 12 },
          { lower: 30, upper: 40, frequency: 18 },
          { lower: 40, upper: 50, frequency: 10 },
          { lower: 50, upper: 60, frequency: 5 },
        ],
      },
      outputs: {
        average: 34.6,
        median: 34.44444444,
        q1: 26.25,
        q3: 42.5,
        sd: 11.24132318,
        variance: 126.3673469,
        mode: 34.28571429,
        total: 50,
      },
    },
    {
      title: 'Whole class of exam scores',
      inputs: {
        bins: [
          { lower: 50, upper: 60, frequency: 3 },
          { lower: 60, upper: 70, frequency: 7 },
          { lower: 70, upper: 80, frequency: 11 },
          { lower: 80, upper: 90, frequency: 9 },
        ],
        population: true,
      },
      outputs: {
        average: 73.66666667,
        median: 74.54545455,
        q1: 66.42857143,
        q3: 81.66666667,
        sd: 9.56846673,
        variance: 91.55555556,
        mode: 76.66666667,
        total: 30,
      },
    },
    {
      title: 'Bins of unequal width',
      inputs: {
        bins: [
          { lower: 0, upper: 10, frequency: 20 },
          { lower: 10, upper: 25, frequency: 24 },
          { lower: 25, upper: 50, frequency: 30 },
          { lower: 50, upper: 100, frequency: 26 },
        ],
      },
      outputs: {
        average: 35.95,
        median: 30,
        q1: 13.125,
        q3: 51.92307692,
        sd: 26.02393032,
        variance: 677.2449495,
        mode: 8.333333333,
        total: 100,
      },
    },
  ],
  refusals: [
    {
      inputs: {
        bins: [
          { lower: 0, upper: 10, frequency: 2 },
          { lower: 5, upper: 15, frequency: 3 },
        ],
      },
      message: 'overlap',
    },
  ],
});
