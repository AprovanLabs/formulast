import { check, defineFormula, f } from 'formulast';
import { out } from '../_shared/common';
import {
  around,
  bars,
  discreteOutputs,
  distribution,
  distributionChart,
} from '../_shared/discrete';
import { binomPmf, binomTails } from '../_shared/dist';

export default defineFormula({
  title: 'Binomial distribution',
  summary: 'Gives the chance of k successes in n independent trials with a fixed success rate.',
  about:
    'Use the binomial distribution for a fixed number of yes-or-no trials, such as coin flips, free throws, or defective parts, when each trial is independent and has the same chance of success. Enter that chance and read every result as a probability from 0 to 1. If you draw from a small group without replacement, use the hypergeometric distribution.',
  tags: [
    'binomial probability',
    'coin flip',
    'bernoulli',
    'successes',
    'trials',
    'cumulative probability',
    'distribution',
    'what are the odds of k successes',
  ],
  equation: 'P(X = k) = C(n, k) pᵏ (1 − p)ⁿ⁻ᵏ\nmean = np\nvariance = np(1 − p)',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods, 1.3.6.6.18 Binomial Distribution',
      url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda366i.htm',
    },
  ],
  inputs: {
    trials: f.integer({ label: 'Number of trials (n)', min: 1, max: 100000 }),
    p: f.number({
      label: 'Success probability (p)',
      help: 'From 0 to 1, so 0.25 means 25%.',
      min: 0,
      max: 1,
      step: 0.05,
    }),
    k: f.integer({ label: 'Number of successes (k)', min: 0, max: 100000 }),
  },
  outputs: {
    ...discreteOutputs,
    mean: out('Expected successes'),
    sd: out('Standard deviation'),
    distribution: distribution('Successes'),
  },
  chart: distributionChart,
  compute: ({ trials: n, p, k }) => {
    check(k <= n, 'Successes can’t exceed the number of trials.', 'k');
    const pmf = (i: number) => binomPmf(i, n, p);
    const mean = n * p;
    const sd = Math.sqrt(n * p * (1 - p));
    return {
      ...around(k, pmf, (i) => binomTails(i, n, p)),
      mean,
      sd,
      distribution: bars(pmf, mean, sd, 0, n),
    };
  },
  examples: [
    {
      title: 'Free throws',
      inputs: { trials: 10, p: 0.75, k: 8 },
      outputs: {
        exactly: 0.2815675735,
        atMost: 0.7559747696,
        atLeast: 0.525592804,
        fewer: 0.474407196,
        more: 0.2440252304,
        mean: 7.5,
        sd: 1.369306394,
      },
    },
    {
      title: 'Defective parts in a large batch',
      inputs: { trials: 50000, p: 0.02, k: 1050 },
      outputs: { exactly: 0.003546230393, atLeast: 0.05777066606 },
    },
    {
      title: 'No successes in five coin flips',
      inputs: { trials: 5, p: 0.5, k: 0 },
      outputs: { exactly: 0.03125, fewer: 0, atLeast: 1 },
    },
  ],
  refusals: [{ inputs: { trials: 5, p: 0.5, k: 6 }, message: 'exceed' }],
});
