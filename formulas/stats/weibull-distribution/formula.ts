import { check, defineFormula, f, steps } from 'formulast';
import { chance, out } from '../_shared/common';
import { lgamma } from '../_shared/dist';
import { maybe, nist, percentileField } from '../_shared/inference';

export default defineFormula({
  title: 'Weibull distribution',
  summary: 'Gives failure probabilities, reliability, and B10 life from a Weibull shape and scale.',
  about:
    'The Weibull distribution models time to failure in reliability engineering. A shape β below 1 means the failure rate falls with age (early failures), 1 means a constant rate, and above 1 means wear-out. The scale η is the age by which 63.2% have failed. B10 life is the age by which 10% have failed. An optional threshold γ shifts the curve for the three-parameter form, where nothing fails before γ. Use the same time unit for scale, threshold, and time. The conditional result is the chance of lasting a further interval given survival so far.',
  tags: [
    'weibull',
    'reliability',
    'b10 life',
    'l10 life',
    'survival function',
    'hazard rate',
    'time to failure',
    'mttf',
    'distribution',
    'what fraction will fail',
  ],
  equation:
    'R(t) = exp(−((t − γ)/η)^β)\nF(t) = 1 − R(t)\nh(t) = (β/η)((t − γ)/η)^(β − 1)\nt_p = γ + η(−ln(1 − p))^(1/β)\nmean = γ + η Γ(1 + 1/β)',
  sources: [
    nist('8.1.6.2 Weibull', 'apr/section1/apr162'),
    nist('1.3.6.6.8 Weibull Distribution', 'eda/section3/eda3668'),
  ],
  inputs: {
    shape: f.number({ label: 'Shape (β)', min: 0.1, max: 100 }),
    scale: f.number({
      label: 'Scale (η)',
      help: 'Characteristic life, in any time unit.',
      min: 1e-9,
      max: 1e12,
    }),
    time: f.number({ label: 'Time (t)', min: 0, max: 1e13 }),
    mission: f.optional(
      f.number({
        label: 'Further interval after t',
        help: 'For the chance of surviving this much longer, given survival to t.',
        min: 0,
        max: 1e13,
      }),
    ),
    percentile: percentileField(5),
    threshold: f.number({
      label: 'Threshold (γ)',
      help: 'Time before which no failures occur.',
      min: 0,
      max: 1e12,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    reliability: chance('Reliability R(t)', 'Probability of surviving past t.'),
    failure: chance('P(failure by t)'),
    conditional: f.optional(
      chance(
        'Conditional reliability',
        'Probability of surviving the further interval, given survival to t.',
      ),
    ),
    hazard: maybe('Hazard rate at t', 'Failures per unit time among survivors.'),
    b10: out('B10 life'),
    median: out('Median life (B50)'),
    mean: out('Mean life (MTTF)'),
    sd: out('Standard deviation'),
    mode: out('Mode'),
    quantile: out('Life at the percentile'),
    pattern: f.text({ label: 'Failure pattern' }),
    curve: f.table({
      label: 'Curve',
      columns: { t: out('Time'), reliability: chance('Reliability'), failure: chance('Failed') },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 't',
    y: ['reliability', 'failure'],
    title: 'Reliability over time',
  },
  compute: ({ shape: b, scale, time, mission, percentile, threshold: g }) => {
    const H = (t: number) => (t <= g ? 0 : ((t - g) / scale) ** b);
    const R = (t: number) => Math.exp(-H(t));
    const F = (t: number) => -Math.expm1(-H(t));
    const Q = (p: number) => g + scale * (-Math.log1p(-p)) ** (1 / b);
    const g1 = Math.exp(lgamma(1 + 1 / b));
    const g2 = Math.exp(lgamma(1 + 2 / b));
    let hazard: number | null = 0;
    if (time > g) hazard = (b / scale) * ((time - g) / scale) ** (b - 1);
    else if (time === g) hazard = b < 1 ? null : b === 1 ? 1 / scale : 0;
    if (hazard !== null && !Number.isFinite(hazard)) hazard = null;
    let conditional: number | null = null;
    if (mission !== null) {
      const h0 = H(time);
      check(
        h0 < 1e12,
        'Survival to t is essentially impossible, so conditional reliability is undefined.',
        'time',
      );
      // Difference of cumulative hazards, stable for small intervals.
      const x0 = time - g;
      const dh = x0 > 0 ? h0 * Math.expm1(b * Math.log1p(mission / x0)) : H(time + mission);
      conditional = Math.exp(-dh);
    }
    const end = Math.max(Q(0.99), Math.min(time * 1.1, Q(0.999999)));
    const start = b > 8 ? Math.max(0, Q(0.0005) - (end - Q(0.0005)) * 0.2) : 0;
    return {
      reliability: R(time),
      failure: F(time),
      conditional,
      hazard,
      b10: Q(0.1),
      median: Q(0.5),
      mean: g + scale * g1,
      sd: scale * Math.sqrt(Math.max(0, g2 - g1 * g1)),
      mode: b > 1 ? g + scale * ((b - 1) / b) ** (1 / b) : g,
      quantile: Q(percentile / 100),
      pattern:
        b < 1
          ? 'Decreasing failure rate (early failures)'
          : b === 1
            ? 'Constant failure rate'
            : 'Increasing failure rate (wear-out)',
      curve: steps(start, end, 51).map((t) => ({ t, reliability: R(t), failure: F(t) })),
    };
  },
  examples: [
    {
      title: 'Bearing wear-out',
      inputs: { shape: 2, scale: 1000, time: 500, mission: 200 },
      outputs: {
        reliability: 0.7788007831,
        failure: 0.2211992169,
        hazard: 0.001,
        b10: 324.592846,
        median: 832.5546112,
        mean: 886.2269255,
        sd: 463.2513752,
        quantile: 226.4802296,
        conditional: 0.7866278611,
      },
    },
    {
      title: 'Early failures in electronics',
      inputs: { shape: 0.6, scale: 5000, time: 100, percentile: 20 },
      outputs: {
        reliability: 0.9087954388,
        failure: 0.09120456122,
        hazard: 0.0005738114999,
        b10: 117.5167621,
        median: 2714.432872,
        mean: 7522.877441,
        sd: 13225.71441,
        quantile: 410.4660467,
      },
    },
    {
      title: 'Three-parameter form',
      inputs: { shape: 1.5, scale: 200, time: 150, threshold: 50 },
      outputs: {
        reliability: 0.7021885013,
        failure: 0.2978114987,
        hazard: 0.005303300859,
        b10: 94.61510513,
        median: 206.6439538,
        mean: 230.5490586,
        sd: 122.5871584,
        quantile: 77.61025331,
      },
    },
  ],
});
