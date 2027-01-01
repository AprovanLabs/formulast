import { defineFormula, f } from 'formulast';
import { ACTUARIAL, money, num, pct, text } from '../_shared/fields';
import { distribution, type Model, moments } from './compound';

const LEVELS = [10, 25, 50, 75, 90, 95, 99, 99.5];

export default defineFormula({
  title: 'Aggregate loss distribution',
  summary:
    'Estimates expected total losses and a high percentile from claim frequency and claim severity.',
  about:
    'The collective risk model treats the number of claims in a period and the size of each claim as separate random quantities. Claim counts follow a Poisson distribution, or a negative binomial when their variance exceeds their mean. Claim sizes follow a gamma or lognormal curve fitted to the mean and coefficient of variation, or are all equal. The total is computed on a grid with the fast Fourier transform. For large portfolios with varying claim sizes, a shifted lognormal curve fitted to the mean, variance, and skewness is used. Claims are assumed independent and unlimited, with no trend or parameter uncertainty.',
  tags: [
    'compound poisson',
    'collective risk model',
    'frequency severity',
    'value at risk',
    'tvar',
    'probable maximum loss',
    'how bad could losses get',
    'aggregate claims',
  ],
  equation:
    'E[S] = E[N] × E[X]\nVar[S] = E[N] × Var[X] + Var[N] × E[X]²\nVaR = smallest s with P(S ≤ s) ≥ p\nTVaR = average of S beyond VaR',
  sources: [
    { title: 'Klugman, Panjer, and Willmot, Loss Models: From Data to Decisions, 5th ed. (2019)' },
    {
      title:
        'Embrechts and Frei, Panjer recursion versus FFT for compound distributions, Mathematical Methods of Operations Research 69 (2009)',
      url: 'https://doi.org/10.1007/s00186-008-0249-2',
    },
  ],
  caution: ACTUARIAL,
  inputs: {
    freq: f.number({ label: 'Expected number of claims', min: 0.01, max: 10000 }),
    mean: f.money({ label: 'Average claim size', min: 1, max: 1e9 }),
    shape: f.choice({
      label: 'Claim size distribution',
      default: 'gamma',
      options: { gamma: 'Gamma', lognormal: 'Lognormal', fixed: 'All claims equal' },
    }),
    cv: f.number({
      label: 'Claim size coefficient of variation',
      help: 'Standard deviation of one claim divided by its mean.',
      min: 0.2,
      max: 4,
      default: 1,
      step: 0.1,
      when: { shape: ['gamma', 'lognormal'] },
    }),
    level: f.percent({ label: 'Percentile', min: 50, max: 99.5, default: 99 }),
    disp: f.number({
      label: 'Claim count variance ÷ mean',
      help: '1 for Poisson. Above 1 uses a negative binomial.',
      min: 1,
      max: 20,
      default: 1,
      step: 0.1,
      advanced: true,
    }),
  },
  outputs: {
    var: money('Loss at the chosen percentile'),
    expected: money('Expected loss'),
    tvar: money('Average loss beyond that percentile'),
    margin: money('Margin above expected loss'),
    sd: money('Standard deviation'),
    spread: num('Coefficient of variation', 3),
    none: pct('Chance of no claims', 2),
    method: text('Method'),
    levels: f.table({
      label: 'Percentiles',
      columns: { level: pct('Percentile', 1), loss: money('Total loss') },
    }),
  },
  chart: {
    type: 'line',
    table: 'levels',
    x: 'level',
    y: ['loss'],
    title: 'Total loss by percentile',
  },
  compute: (i) => {
    const m: Model = {
      freq: i.freq,
      disp: i.disp,
      mean: i.mean,
      cv: i.shape === 'fixed' ? 0 : i.cv,
      shape: i.shape,
    };
    const { avg, sd, p0 } = moments(m);
    const d = distribution(m);
    const p = i.level / 100;
    const v = d.quantile(p);
    return {
      var: v,
      expected: avg,
      tvar: d.tailMean(p),
      margin: v - avg,
      sd,
      spread: sd / avg,
      none: p0 * 100,
      method:
        d.method === 'approx'
          ? 'Fitted to mean, variance, and skewness'
          : m.shape === 'fixed'
            ? 'Exact count distribution'
            : 'Numerical convolution',
      levels: [...new Set([...LEVELS, i.level])]
        .sort((a, b) => a - b)
        .map((level) => ({ level, loss: d.quantile(level / 100) })),
    };
  },
  examples: [
    {
      title: 'Ten claims a year',
      inputs: { freq: 10, mean: 5000 },
      outputs: { expected: 50000, sd: 22360.68, var: 112468.9, tvar: 124448.5 },
      tolerance: 150,
    },
    {
      title: 'Overdispersed counts',
      inputs: { freq: 40, mean: 2000, cv: 1.5, disp: 2, level: 95 },
      outputs: { expected: 80000, var: 126515.1 },
      tolerance: 150,
    },
    {
      title: 'Rare claims',
      inputs: { freq: 0.5, mean: 10000, level: 90 },
      outputs: { var: 17489.7 },
      tolerance: 100,
    },
    {
      title: 'Fixed benefit per claim',
      inputs: { freq: 20, mean: 1000, shape: 'fixed' },
      outputs: { expected: 20000, var: 31000, margin: 11000 },
    },
    {
      title: 'Fixed benefit, negative binomial',
      inputs: { freq: 5, mean: 1000, shape: 'fixed', disp: 2, level: 95 },
      outputs: { var: 11000 },
    },
    {
      title: 'Lognormal claims',
      inputs: { freq: 25, mean: 4000, shape: 'lognormal', cv: 2, disp: 1.5 },
      outputs: { expected: 100000, sd: 46904.1576 },
      tolerance: 0.01,
    },
    {
      title: 'Large portfolio',
      inputs: { freq: 1000, mean: 1000 },
      outputs: { expected: 1000000, var: 1106230.6, tvar: 1122277.5 },
      tolerance: 3000,
    },
  ],
});
