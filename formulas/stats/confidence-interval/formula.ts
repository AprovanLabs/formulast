import { check, defineFormula, f, formatNumber } from 'formulast';
import { confidence, fromEdge, linked, places, spread, value } from '../_shared/common';
import { binomTails, normIsf, tIsf } from '../_shared/dist';

/** The p at which a rising tail probability reaches target. */
function solveP(g: (p: number) => number, target: number) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (g(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** A bound that reads as a percentage for proportions. */
const bound = (label: string, help?: string) => {
  const pct = { label: `${label} (%)` };
  return f.number({
    label,
    help,
    follows: { method: { wilson: pct, exact: pct, wald: pct } },
  });
};

export default defineFormula({
  title: 'Confidence interval',
  summary: 'Builds a confidence interval for a mean or a proportion from summary figures.',
  about:
    'A 95% confidence interval comes from a procedure that captures the true value in 95% of repeated samples. For a mean, the t interval suits the usual case where the standard deviation comes from the sample; choose z only when the population value is known. For a proportion, the Wilson score interval is the dependable default. Clopper–Pearson is conservative and guarantees at least the stated coverage, while the simple Wald interval is unreliable for small samples or proportions near 0 or 1. All assume a random, independent sample.',
  tags: [
    'ci',
    'margin of error',
    'wilson score',
    'clopper pearson',
    'wald',
    't interval',
    'proportion',
    'interval estimate',
    'how precise is my estimate',
  ],
  equation:
    'mean: x̄ ± t* × s ÷ √n\nWilson: [p̂ + z²/2n ± z √(p̂(1 − p̂)/n + z²/4n²)] ÷ (1 + z²/n)\nWald: p̂ ± z √(p̂(1 − p̂)/n)\nClopper–Pearson: Beta quantiles (k, n − k + 1) and (k + 1, n − k)',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 1.3.5.2 Confidence Limits for the Mean',
      url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda352.htm',
    },
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods, 7.2.4.1 Confidence intervals',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm',
    },
  ],
  inputs: {
    method: f.choice({
      label: 'Estimate and method',
      default: 't',
      options: {
        t: 'Mean, t interval',
        z: 'Mean, z interval (σ known)',
        wilson: 'Proportion, Wilson score',
        exact: 'Proportion, Clopper–Pearson exact',
        wald: 'Proportion, Wald',
      },
    }),
    n: f.integer({ label: 'Sample size (n)', min: 2, max: 1000000 }),
    mean: f.optional(linked(value('Sample mean'), { when: { method: ['t', 'z'] } })),
    sd: f.optional(
      linked(spread('Standard deviation'), {
        when: { method: ['t', 'z'] },
        follows: {
          method: {
            t: { label: 'Sample standard deviation (s)' },
            z: { label: 'Population standard deviation (σ)' },
          },
        },
      }),
    ),
    successes: f.optional(
      f.integer({
        label: 'Number of successes',
        when: { method: ['wilson', 'exact', 'wald'] },
        min: 0,
        max: 1000000,
      }),
    ),
    level: confidence,
  },
  outputs: {
    interval: f.text({ label: 'Confidence interval' }),
    lower: bound('Lower bound'),
    upper: bound('Upper bound'),
    estimate: bound('Point estimate'),
    margin: bound('Half-width', 'Half the width of the interval.'),
  },
  compute: ({ method, n, mean, sd, successes: k, level }) => {
    const a = (1 - level / 100) / 2;
    const z = normIsf(a);
    let estimate: number;
    let lower: number;
    let upper: number;
    const isMean = method === 't' || method === 'z';
    if (isMean) {
      check(mean !== null, 'Enter the sample mean.', 'mean');
      check(sd !== null, 'Enter the standard deviation.', 'sd');
      const crit = method === 't' ? tIsf(a, n - 1) : z;
      const half = (crit * sd) / Math.sqrt(n);
      estimate = mean;
      lower = mean - half;
      upper = mean + half;
    } else {
      check(k !== null, 'Enter the number of successes.', 'successes');
      check(k <= n, 'Successes can’t exceed the sample size.', 'successes');
      const p = k / n;
      if (method === 'wilson') {
        const d = 1 + (z * z) / n;
        const c = (p + (z * z) / (2 * n)) / d;
        const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
        lower = k === 0 ? 0 : c - h;
        upper = k === n ? 1 : c + h;
      } else if (method === 'wald') {
        const h = z * Math.sqrt((p * (1 - p)) / n);
        lower = Math.max(0, p - h);
        upper = Math.min(1, p + h);
      } else {
        lower = k === 0 ? 0 : solveP((q) => binomTails(k - 1, n, q)[1], a);
        upper = k === n ? 1 : solveP((q) => binomTails(k, n, q)[1], 1 - a);
      }
      estimate = p * 100;
      lower *= 100;
      upper *= 100;
    }
    const half = (upper - lower) / 2;
    // A narrow interval around a large mean needs more places than the usual format gives.
    const narrow = isMean && Math.abs(estimate) < 1e15 && half < Math.abs(estimate) * 1e-3;
    const decimals = isMean
      ? Math.min(20, 2 - Math.floor(Math.log10(Math.max(half, Math.abs(estimate) * 1e-14))))
      : places([half, fromEdge(lower), fromEdge(upper)]);
    const show = (v: number) =>
      !isMean
        ? `${formatNumber(v, { decimals })}%`
        : narrow
          ? formatNumber(v, { decimals: Math.max(0, decimals) })
          : formatNumber(v);
    return {
      interval: `${show(lower)} to ${show(upper)}`,
      lower,
      upper,
      estimate,
      margin: half,
    };
  },
  examples: [
    {
      title: 'Mean delivery time',
      inputs: { method: 't', n: 100, mean: 42.5, sd: 12 },
      outputs: { lower: 40.11893966, upper: 44.88106034 },
    },
    {
      title: 'Known population spread, 99%',
      inputs: { method: 'z', n: 100, mean: 500, sd: 20, level: 99 },
      outputs: { margin: 5.151658607 },
    },
    {
      title: 'Survey share, Wilson',
      inputs: { method: 'wilson', n: 200, successes: 26 },
      outputs: { lower: 9.02820228, upper: 18.36635187, estimate: 13 },
    },
    {
      title: 'No failures, exact',
      inputs: { method: 'exact', n: 50, successes: 0 },
      outputs: { lower: 0, upper: 7.112173646 },
    },
    {
      title: 'Exact interval, 90%',
      inputs: { method: 'exact', n: 40, successes: 12, level: 90 },
      outputs: { lower: 18.31212706, upper: 44.02797378 },
    },
    {
      title: 'Wald interval',
      inputs: { method: 'wald', n: 400, successes: 180 },
      outputs: { lower: 40.12465115, upper: 49.87534885 },
    },
    {
      title: 'Rare event in a large sample',
      inputs: { method: 'wilson', n: 1000000, successes: 10 },
      outputs: { interval: '0.000543% to 0.001841%', lower: 0.000543199484, upper: 0.00184093724 },
    },
    {
      title: 'Tightly measured mean',
      inputs: { method: 'z', n: 100, mean: 50000, sd: 1 },
      outputs: { interval: '49,999.804 to 50,000.196' },
    },
  ],
  refusals: [{ inputs: { method: 'wilson', n: 10, successes: 11 }, message: 'exceed' }],
});
