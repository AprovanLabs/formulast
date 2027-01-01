import { check, defineFormula, f } from 'formulast';
import { out } from '../_shared/common';
import {
  around,
  bars,
  discreteOutputs,
  distribution,
  distributionChart,
} from '../_shared/discrete';
import { lchoose } from '../_shared/dist';

export default defineFormula({
  title: 'Hypergeometric distribution',
  summary: 'Gives the chance of drawing k marked items from a finite group without replacement.',
  about:
    'Use this when each draw changes what is left: cards dealt from a deck, lottery numbers, or parts inspected from a small lot. “Successes” are simply the items you are counting. Probabilities run from 0 to 1. Counts up to 10,000 are supported.',
  tags: [
    'hypergeometric',
    'without replacement',
    'sampling',
    'cards',
    'lottery',
    'deck',
    'distribution',
    'odds of drawing cards',
  ],
  equation:
    'P(X = k) = C(K, k) C(N − K, n − k) ÷ C(N, n)\nmean = nK ÷ N\nvariance = n(K/N)(1 − K/N)(N − n)/(N − 1)',
  inputs: {
    population: f.integer({ label: 'Population size (N)', min: 1, max: 10000 }),
    successes: f.integer({ label: 'Successes in population (K)', min: 0, max: 10000 }),
    draws: f.integer({ label: 'Number drawn (n)', min: 0, max: 10000 }),
    k: f.integer({ label: 'Successes drawn (k)', min: 0, max: 10000 }),
  },
  outputs: {
    ...discreteOutputs,
    mean: out('Expected successes'),
    sd: out('Standard deviation'),
    distribution: distribution('Successes'),
  },
  chart: distributionChart,
  compute: ({ population: N, successes: K, draws: n, k }) => {
    check(K <= N, 'Successes can’t exceed the population size.', 'successes');
    check(n <= N, 'You can’t draw more items than the population holds.', 'draws');
    check(k <= n, 'Successes drawn can’t exceed the number drawn.', 'k');
    const lo = Math.max(0, n + K - N);
    const hi = Math.min(n, K);
    const base = lchoose(N, n);
    const pmf = (i: number) =>
      i < lo || i > hi ? 0 : Math.min(1, Math.exp(lchoose(K, i) + lchoose(N - K, n - i) - base));
    const mean = (n * K) / N;
    const share = K / N;
    const sd = N > 1 ? Math.sqrt((mean * (1 - share) * (N - n)) / (N - 1)) : 0;
    // Sum outward from the cut so that the smaller tail keeps its precision.
    const tails = (c: number) => {
      if (c < lo) return [0, 1];
      if (c >= hi) return [1, 0];
      let s = 0;
      if (c < mean) {
        for (let i = c; i >= lo; i--) {
          const p = pmf(i);
          s += p;
          if (p <= s * 1e-18) break;
        }
        s = Math.min(1, s);
        return [s, 1 - s];
      }
      for (let i = c + 1; i <= hi; i++) {
        const p = pmf(i);
        s += p;
        if (p <= s * 1e-18) break;
      }
      s = Math.min(1, s);
      return [1 - s, s];
    };
    return { ...around(k, pmf, tails), mean, sd, distribution: bars(pmf, mean, sd, lo, hi) };
  },
  examples: [
    {
      title: 'Two aces in a five-card hand',
      inputs: { population: 52, successes: 4, draws: 5, k: 2 },
      outputs: {
        exactly: 0.03992981808,
        atMost: 0.998245452,
        atLeast: 0.04168436605,
        mean: 0.3846153846,
        sd: 0.572000112,
      },
    },
    {
      title: 'Three matches in a 6/49 lottery',
      inputs: { population: 49, successes: 6, draws: 6, k: 3 },
      outputs: { exactly: 0.01765040387 },
    },
    {
      title: 'Inspecting a large lot',
      inputs: { population: 5000, successes: 800, draws: 1000, k: 140 },
      outputs: { atMost: 0.02881817638, more: 0.9711818236 },
    },
  ],
  refusals: [{ inputs: { population: 10, successes: 4, draws: 11, k: 1 }, message: 'more items' }],
});
