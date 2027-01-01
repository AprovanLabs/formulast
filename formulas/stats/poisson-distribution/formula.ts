import { defineFormula, f } from 'formulast';
import { out } from '../_shared/common';
import {
  around,
  bars,
  discreteOutputs,
  distribution,
  distributionChart,
} from '../_shared/discrete';
import { discreteQuantile, poissonPmf, poissonTails } from '../_shared/dist';

export default defineFormula({
  title: 'Poisson distribution',
  summary: 'Gives the chance of seeing k events in an interval when you know the average count.',
  about:
    'The Poisson distribution models counts of independent events that happen at a steady average rate: calls per hour, typos per page, or arrivals per minute. Give the average for the same length of interval you care about. Real counts often vary more than this model allows, especially when events trigger one another. Results are probabilities from 0 to 1.',
  tags: [
    'poisson probability',
    'event rate',
    'arrivals',
    'count data',
    'lambda',
    'cumulative probability',
    'distribution',
    'how likely are k events',
  ],
  equation: 'P(X = k) = λᵏ e⁻λ ÷ k!\nvariance = λ',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods, 1.3.6.6.19 Poisson Distribution',
      url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda366j.htm',
    },
  ],
  inputs: {
    rate: f.number({ label: 'Average events (λ)', min: 0.0001, max: 100000 }),
    k: f.integer({ label: 'Number of events (k)', min: 0, max: 200000 }),
  },
  outputs: {
    ...discreteOutputs,
    sd: out('Standard deviation'),
    p95: f.integer({
      label: '95th percentile count',
      help: 'The smallest count with P(X ≤ count) of at least 0.95.',
    }),
    distribution: distribution('Events'),
  },
  chart: distributionChart,
  compute: ({ rate, k }) => {
    const pmf = (i: number) => poissonPmf(i, rate);
    const sd = Math.sqrt(rate);
    return {
      ...around(k, pmf, (i) => poissonTails(i, rate)),
      sd,
      p95: discreteQuantile(
        (i) => poissonTails(i, rate)[0],
        0.95,
        0,
        Math.ceil(rate + 10 * sd + 10),
      ),
      distribution: bars(pmf, rate, sd, 0, Infinity),
    };
  },
  examples: [
    {
      title: 'Support calls per hour',
      inputs: { rate: 4, k: 6 },
      outputs: {
        exactly: 0.1041956346,
        atMost: 0.8893260216,
        atLeast: 0.214869613,
        more: 0.1106739784,
        sd: 2,
        p95: 8,
      },
    },
    {
      title: 'A quiet interval',
      inputs: { rate: 2.5, k: 0 },
      outputs: { exactly: 0.08208499862, fewer: 0, p95: 5 },
    },
    {
      title: 'Busy website',
      inputs: { rate: 20000, k: 20300 },
      outputs: { atLeast: 0.01727012974, p95: 20233 },
    },
  ],
});
