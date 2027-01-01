import { check, defineFormula, f, steps } from 'formulast';
import { chance, out } from '../_shared/common';

export default defineFormula({
  title: 'Exponential distribution',
  summary: 'Gives the chance that the wait for the next event is shorter or longer than some time.',
  about:
    'The exponential distribution describes the gap between independent events that occur at a constant average rate, such as customer arrivals or component failures. Describe the process by its rate or by its average wait, in any time unit you like. The model has no memory: time already waited doesn’t change the outlook, which makes it a poor fit for things that wear out.',
  tags: [
    'waiting time',
    'time between events',
    'reliability',
    'survival',
    'interarrival',
    'poisson process',
    'distribution',
    'how long until the next event',
  ],
  equation: 'P(T ≤ t) = 1 − e^(−λt)\nP(T > t) = e^(−λt)\nmean = 1 ÷ λ\nmedian = ln 2 ÷ λ',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods, 1.3.6.6.7 Exponential Distribution',
      url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda3667.htm',
    },
  ],
  inputs: {
    given: f.choice({
      label: 'Describe the process by',
      default: 'mean',
      options: { mean: 'Average wait', rate: 'Events per unit of time (λ)' },
    }),
    amount: f.number({
      label: 'Average wait or rate',
      min: 1e-9,
      max: 1e12,
      follows: { given: { mean: { label: 'Average wait' }, rate: { label: 'Rate (λ)' } } },
    }),
    time: f.number({ label: 'Time (t)', min: 0, max: 1e12 }),
    percentile: f.percent({
      label: 'Percentile to look up',
      min: 0.01,
      max: 99.99,
      default: 90,
      advanced: true,
    }),
  },
  outputs: {
    within: chance('P(T ≤ t)', 'Probability the event happens within t.'),
    beyond: chance('P(T > t)', 'Probability the wait lasts longer than t.'),
    mean: out('Average wait'),
    median: out('Median wait'),
    rate: out('Rate (λ)'),
    quantile: out('Wait at the percentile'),
    curve: f.table({
      label: 'Curve',
      columns: { t: out('Time'), within: chance('P(T ≤ t)'), beyond: chance('P(T > t)') },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 't',
    y: ['within', 'beyond'],
    title: 'Chance over time',
  },
  compute: ({ given, amount, time, percentile }) => {
    const rate = given === 'rate' ? amount : 1 / amount;
    const mean = 1 / rate;
    check(time <= 1e6 * mean, 'That time is far beyond the average wait. Check the units.', 'time');
    const end = Math.max(5 * mean, Math.min(time * 1.2, 20 * mean));
    return {
      within: -Math.expm1(-rate * time),
      beyond: Math.exp(-rate * time),
      mean,
      median: Math.LN2 * mean,
      rate,
      quantile: -Math.log1p(-percentile / 100) * mean,
      curve: steps(0, end, 41).map((t) => ({
        t,
        within: -Math.expm1(-rate * t),
        beyond: Math.exp(-rate * t),
      })),
    };
  },
  examples: [
    {
      title: 'Bus every 10 minutes on average',
      inputs: { amount: 10, time: 5 },
      outputs: {
        within: 0.3934693403,
        beyond: 0.6065306597,
        median: 6.931471806,
        quantile: 23.02585093,
      },
    },
    {
      title: 'Three calls per hour',
      inputs: { given: 'rate', amount: 3, time: 0.5, percentile: 50 },
      outputs: { within: 0.7768698399, mean: 0.3333333333, quantile: 0.2310490602 },
    },
  ],
});
