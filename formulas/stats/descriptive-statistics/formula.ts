import { defineFormula, f, mean, quantile, stdev, sum } from 'formulast';

export default defineFormula({
  title: 'Descriptive statistics',
  summary: 'Summarizes a list of numbers with its mean, median, spread, and quartiles.',
  about:
    'Paste numbers separated by commas, spaces, or new lines. Standard deviation treats the list as a sample of a larger group unless you say it is the whole population. Quartiles interpolate linearly between neighboring values, the method most spreadsheets use by default.',
  tags: [
    'mean',
    'median',
    'average',
    'standard deviation',
    'variance',
    'quartiles',
    'summary statistics',
  ],
  equation:
    'mean = Σx ÷ n\nsample variance = Σ(x − mean)² ÷ (n − 1)\nstandard deviation = √variance',
  inputs: {
    values: f.list({
      label: 'Numbers',
      of: f.number({ label: 'Value', min: -1e100, max: 1e100 }),
      min: 2,
      max: 1000,
    }),
    population: f.boolean({ label: 'This list is the whole population', default: false }),
  },
  outputs: {
    average: f.number({ label: 'Mean' }),
    median: f.number({ label: 'Median' }),
    deviation: f.number({
      label: 'Standard deviation',
      follows: {
        population: {
          false: { label: 'Sample standard deviation' },
          true: { label: 'Population standard deviation' },
        },
      },
    }),
    count: f.integer({ label: 'Count' }),
    total: f.number({ label: 'Sum' }),
    minimum: f.number({ label: 'Minimum' }),
    q1: f.number({ label: 'First quartile' }),
    q3: f.number({ label: 'Third quartile' }),
    maximum: f.number({ label: 'Maximum' }),
    histogram: f.table({
      label: 'Distribution',
      columns: { from: f.number({ label: 'Bin start' }), n: f.integer({ label: 'Count' }) },
    }),
  },
  chart: { type: 'bar', table: 'histogram', x: 'from', y: ['n'], title: 'Distribution' },
  compute: ({ values, population }) => {
    const s = values.slice().sort((a, b) => a - b);
    const lo = s[0];
    const hi = s[s.length - 1];
    const bins = hi === lo ? 1 : Math.min(12, Math.ceil(Math.log2(s.length) + 1));
    const width = (hi - lo) / bins || 1;
    const histogram = Array.from({ length: bins }, (_, i) => ({ from: lo + i * width, n: 0 }));
    for (const v of s) histogram[Math.min(bins - 1, Math.floor((v - lo) / width))].n++;
    return {
      average: mean(s),
      median: quantile(s, 0.5),
      deviation: stdev(s, population),
      count: s.length,
      total: sum(s),
      minimum: lo,
      q1: quantile(s, 0.25),
      q3: quantile(s, 0.75),
      maximum: hi,
      histogram,
    };
  },
  examples: [
    {
      title: 'Commute times',
      inputs: { values: [22, 25, 19, 31, 28, 24, 26, 45, 23, 27, 25, 30] },
      outputs: { average: 27.083333, median: 25.5, q1: 23.75, q3: 28.5, count: 12 },
    },
    {
      title: 'Textbook population',
      inputs: { values: [2, 4, 4, 4, 5, 5, 7, 9], population: true },
      outputs: { average: 5, deviation: 2, total: 40 },
    },
  ],
});
