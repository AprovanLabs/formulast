import { check, defineFormula, f, solve } from 'formulast';
import { gammaTails, Z } from '../_shared/common';

const TAIL = { c90: 0.05, c95: 0.025, c99: 0.005 };

/** Exact (Garwood) limits for a Poisson count. */
function poisson(r: number, a: number): [number, number] {
  const top = 3 * r + 30;
  const lo = solve((l) => gammaTails(r, l)[0] - a, 0, r + 1) ?? 0;
  const hi = solve((l) => gammaTails(r + 1, l)[1] - a, 0, top) ?? top;
  return [lo, hi];
}

export default defineFormula({
  title: 'Mark-recapture estimate',
  summary:
    'Estimates the size of an animal population from marked and recaptured individuals, with a confidence interval.',
  about:
    'Mark a first sample, release it, and later count how many in a second sample carry marks. Chapman’s version corrects the upward bias of the classic Lincoln-Petersen ratio and is the better choice for small samples. Both assume a closed population, lasting marks that don’t affect survival, and an equal chance of capture for every animal. The interval follows Seber’s guide as Krebs applies it: a Wilson binomial interval when more than 10% of the second sample is marked, a normal approximation above 50 recaptures, and exact Poisson limits otherwise. The lower limit never falls below the number of distinct animals seen. Fewer than 7 recaptures leaves the estimate unreliable, and with none there is no upper limit to give.',
  tags: [
    'mark recapture',
    'lincoln petersen',
    'lincoln index',
    'chapman estimator',
    'capture recapture',
    'population estimate',
    'ecology',
    'how to estimate population size',
  ],
  equation:
    'Lincoln-Petersen: N = M × C ÷ R\nChapman: N = (M + 1)(C + 1) ÷ (R + 1) − 1\nChapman variance = (M + 1)(C + 1)(M − R)(C − R) ÷ [(R + 1)²(R + 2)]\nLincoln-Petersen variance = M²C(C − R) ÷ R³',
  sources: [
    {
      title: 'Krebs, C. J. Ecological Methodology, chapter 2: Estimating abundance and density',
      url: 'https://www.zoology.ubc.ca/~krebs/downloads/krebs_chapter_02_2021.pdf',
    },
    { title: 'Seber, G. A. F. (1982). The Estimation of Animal Abundance and Related Parameters' },
  ],
  inputs: {
    marked: f.integer({ label: 'Marked in first sample (M)', min: 1, max: 10000000 }),
    caught: f.integer({
      label: 'Caught in second sample (C)',
      min: 1,
      max: 10000000,
      help: 'Marked and unmarked together.',
    }),
    recaptured: f.integer({ label: 'Marked in second sample (R)', min: 0, max: 10000000 }),
    method: f.choice({
      label: 'Estimator',
      default: 'chapman',
      options: { chapman: 'Chapman', petersen: 'Lincoln-Petersen' },
    }),
    level: f.choice({
      label: 'Confidence level',
      default: 'c95',
      options: { c90: '90%', c95: '95%', c99: '99%' },
    }),
  },
  outputs: {
    population: f.number({ label: 'Estimated population', decimals: 0 }),
    low: f.number({ label: 'Lower confidence limit', decimals: 0 }),
    high: f.number({ label: 'Upper confidence limit', decimals: 0 }),
    se: f.number({ label: 'Standard error', decimals: 1 }),
    share: f.percent({ label: 'Share marked in second sample', decimals: 1 }),
    interval: f.text({ label: 'Interval method' }),
  },
  compute: ({ marked: m, caught: c, recaptured: r, method, level }) => {
    check(r <= c, 'Recaptures can’t exceed the number caught in the second sample.', 'recaptured');
    check(r <= m, 'Recaptures can’t exceed the number marked.', 'recaptured');
    const chapman = method === 'chapman';
    check(
      r > 0,
      'With no recaptures there is no reliable estimate or upper limit. Mark or catch more animals.',
      'recaptured',
    );
    const est = (x: number) => (chapman ? ((m + 1) * (c + 1)) / (x + 1) - 1 : (m * c) / x);
    const variance = chapman
      ? ((m + 1) * (c + 1) * (m - r) * (c - r)) / ((r + 1) ** 2 * (r + 2))
      : (m * m * c * (c - r)) / r ** 3;
    const z = Z[level];
    const p = r / c;
    let low: number;
    let high: number;
    let interval: string;
    if (p > 0.1) {
      const d = 1 + (z * z) / c;
      const mid = (p + (z * z) / (2 * c)) / d;
      const h = (z * Math.sqrt((p * (1 - p)) / c + (z * z) / (4 * c * c))) / d;
      low = m / Math.min(1, mid + h);
      high = m / (mid - h);
      interval = 'Binomial (Wilson)';
    } else if (r > 50) {
      const h = z * Math.sqrt(((1 - r / m) * p * (1 - p)) / (c - 1)) + 1 / (2 * c);
      low = m / (p + h);
      high = m / (p - h);
      interval = 'Normal approximation';
    } else {
      const [a, b] = poisson(r, TAIL[level]);
      low = est(b);
      high = est(a);
      interval = 'Poisson (exact)';
    }
    return {
      population: est(r),
      low: Math.max(low, m + c - r),
      high,
      se: Math.sqrt(variance),
      share: 100 * p,
      interval,
    };
  },
  examples: [
    {
      title: 'Snowshoe hares, Chapman',
      inputs: { marked: 948, caught: 421, recaptured: 167 },
      outputs: { population: 2383, low: 2135, high: 2700, interval: 'Binomial (Wilson)' },
      tolerance: 1,
    },
    {
      title: 'Snowshoe hares, Lincoln-Petersen',
      inputs: { marked: 948, caught: 421, recaptured: 167, method: 'petersen' },
      outputs: { population: 2390, low: 2135, high: 2700 },
      tolerance: 1,
    },
    {
      title: 'Large sample, normal interval',
      inputs: { marked: 1800, caught: 800, recaptured: 73, method: 'petersen' },
      outputs: { low: 16154, high: 25326, interval: 'Normal approximation' },
      tolerance: 3,
    },
    {
      title: 'Few recaptures, Poisson interval',
      inputs: { marked: 600, caught: 200, recaptured: 13 },
      outputs: {
        population: 8627.642857,
        low: 5199.126611,
        high: 15247.89226,
        se: 2123.740521,
        share: 6.5,
      },
    },
    {
      title: 'Classroom example',
      inputs: { marked: 100, caught: 80, recaptured: 20 },
      outputs: { population: 388.6, se: 63.6 },
      tolerance: 0.05,
    },
    {
      title: 'Birds at 99% confidence',
      inputs: { marked: 50, caught: 22, recaptured: 14, level: 'c99' },
      outputs: {
        population: 77.2,
        low: 59.63251123,
        high: 134.7470105,
        se: 9.687104831,
        share: 63.63636364,
      },
    },
    {
      title: 'Poisson interval at 90% confidence',
      inputs: { marked: 400, caught: 300, recaptured: 12, level: 'c90' },
      outputs: {
        population: 9283.692308,
        low: 5903.394798,
        high: 15230.92365,
        se: 2387.592306,
        share: 4,
      },
    },
  ],
  refusals: [
    { inputs: { marked: 10, caught: 20, recaptured: 11 }, message: 'exceed' },
    { inputs: { marked: 40, caught: 30, recaptured: 0 }, message: 'no recaptures' },
  ],
});
