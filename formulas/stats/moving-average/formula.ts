import { check, defineFormula, f, mean } from 'formulast';
import { out, sample } from '../_shared/common';

export default defineFormula({
  title: 'Moving average',
  summary: 'Smooths a series with a simple, weighted, or exponential moving average.',
  about:
    'Enter values from oldest to newest. Each average looks back over the chosen number of points, so the first result appears once a full window exists. The simple average weights every point equally. The weighted average gives the newest point the most weight, stepping down linearly. The exponential average uses a smoothing factor of 2 ÷ (window + 1), starts from the simple average of the first window, and never fully forgets older points. Longer windows are smoother but react later.',
  tags: [
    'rolling average',
    'sma',
    'ema',
    'wma',
    'exponential moving average',
    'smoothing',
    'time series',
    'running mean',
    'how to smooth noisy data',
  ],
  equation:
    'SMA = (xₜ + … + xₜ₋ₙ₊₁) ÷ n\nWMA = Σ i·xₜ₋ₙ₊ᵢ ÷ (n(n + 1)/2)\nEMAₜ = α xₜ + (1 − α) EMAₜ₋₁, α = 2 ÷ (n + 1)',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 6.4.2 What are Moving Average or Smoothing Techniques?',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section4/pmc42.htm',
    },
  ],
  inputs: {
    values: sample('Series, oldest first'),
    window: f.integer({ label: 'Window length', min: 2, max: 500, default: 3 }),
    method: f.choice({
      label: 'Method',
      default: 'simple',
      options: { simple: 'Simple', weighted: 'Linearly weighted', exponential: 'Exponential' },
    }),
  },
  outputs: {
    latest: out('Latest moving average'),
    gap: out('Latest value minus average'),
    change: f.optional(out('Change since previous average')),
    series: f.table({
      label: 'Smoothed series',
      max: 1000,
      columns: {
        step: f.integer({ label: 'Point' }),
        value: out('Value'),
        average: out('Moving average'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'series',
    x: 'step',
    y: ['value', 'average'],
    title: 'Series and moving average',
    scale: 'fit',
  },
  compute: ({ values, window: w, method }) => {
    check(
      w <= values.length,
      `The window can’t be longer than the ${values.length} values given.`,
      'window',
    );
    const k = 2 / (w + 1);
    const weights = (w * (w + 1)) / 2;
    const series = [];
    let avg = mean(values.slice(0, w));
    let total = avg * w;
    let weighted = 0;
    for (let j = 0; j < w; j++) weighted += values[j] * (j + 1);
    for (let i = w - 1; i < values.length; i++) {
      if (i >= w) {
        weighted += w * values[i] - total;
        total += values[i] - values[i - w];
      }
      if (method === 'exponential') {
        if (i >= w) avg += k * (values[i] - avg);
      } else avg = method === 'weighted' ? weighted / weights : total / w;
      series.push({ step: i + 1, value: values[i], average: avg });
    }
    const last = series[series.length - 1];
    return {
      latest: last.average,
      gap: last.value - last.average,
      change: series.length > 1 ? last.average - series[series.length - 2].average : null,
      series,
    };
  },
  examples: [
    {
      title: 'Weekly sales, 3-point simple',
      inputs: { values: [120, 135, 128, 150, 162, 158, 170, 181, 175, 190], window: 3 },
      outputs: { latest: 182, gap: 8, change: 6.666666667 },
    },
    {
      title: 'Exponential, 5 points',
      inputs: {
        values: [120, 135, 128, 150, 162, 158, 170, 181, 175, 190],
        window: 5,
        method: 'exponential',
      },
      outputs: {
        latest: 174.5349794,
        series: [
          { average: 139 },
          { average: 145.3333333 },
          { average: 153.5555556 },
          { average: 162.7037037 },
          { average: 166.8024691 },
          { average: 174.5349794 },
        ],
      },
    },
    {
      title: 'Weighted over the whole series',
      inputs: { values: [10, 20, 60], window: 3, method: 'weighted' },
      outputs: { latest: 38.33333333, change: null },
    },
  ],
  refusals: [{ inputs: { values: [1, 2], window: 3 }, message: 'window' }],
});
