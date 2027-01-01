import { check, defineFormula, f } from 'formulast';
import { confidence } from '../_shared/common';
import { normIsf } from '../_shared/dist';

export default defineFormula({
  title: 'Margin of error',
  summary: 'Finds the plus-or-minus range around a poll or survey percentage.',
  about:
    'Polls report a margin of error to show how much a result could shift from sampling alone. Use 50% for the widest, headline margin that polls usually quote. If you sampled a sizable share of a small group, enter the population size to narrow the margin. This uses the normal approximation, which gets shaky below about 30 responses or near 0% and 100%. It covers random sampling error only, and says nothing about bias from who chose to respond or how questions were worded.',
  tags: [
    'moe',
    'poll',
    'survey error',
    'sampling error',
    'polling',
    'confidence interval',
    'plus or minus',
    'how accurate is this poll',
  ],
  equation: 'MOE = z × √(p(1 − p) ÷ n)\nfinite population: MOE × √((N − n) ÷ (N − 1))',
  inputs: {
    n: f.integer({ label: 'Number of responses', min: 2, max: 1e9 }),
    proportion: f.percent({ label: 'Observed proportion', min: 0.1, max: 99.9, default: 50 }),
    level: confidence,
    population: f.optional(
      f.integer({
        label: 'Population size',
        help: 'Leave blank if large or unknown.',
        min: 2,
        max: 1e12,
      }),
    ),
  },
  outputs: {
    margin: f.percent({ label: 'Margin of error (±)', decimals: 2 }),
    lower: f.percent({ label: 'Lower end', decimals: 2 }),
    upper: f.percent({ label: 'Upper end', decimals: 2 }),
    standardError: f.percent({ label: 'Standard error', decimals: 2 }),
    bySize: f.table({
      label: 'Margins by sample size',
      columns: {
        responses: f.integer({ label: 'Responses' }),
        margin: f.percent({ label: 'Margin of error', decimals: 2 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'bySize',
    x: 'responses',
    y: ['margin'],
    title: 'How more responses narrow the margin',
  },
  compute: ({ n, proportion, level, population }) => {
    check(
      population === null || n <= population,
      'Responses can’t exceed the population size.',
      'n',
    );
    const p = proportion / 100;
    const z = normIsf((1 - level / 100) / 2);
    const se = (m: number) =>
      Math.sqrt((p * (1 - p)) / m) *
      (population === null ? 1 : Math.sqrt((population - m) / (population - 1)));
    const margin = 100 * z * se(n);
    const sizes = [50, 100, 200, 300, 400, 600, 800, 1000, 1500, 2000, 3000, 5000].filter(
      (m) => population === null || m <= population,
    );
    if (!sizes.includes(n)) sizes.push(n);
    sizes.sort((a, b) => a - b);
    return {
      margin,
      lower: Math.max(0, proportion - margin),
      upper: Math.min(100, proportion + margin),
      standardError: 100 * se(n),
      bySize: sizes.map((m) => ({ responses: m, margin: 100 * z * se(m) })),
    };
  },
  examples: [
    {
      title: 'Poll of 1,000 voters',
      inputs: { n: 1000, proportion: 52 },
      outputs: { margin: 3.096494989, lower: 48.90350501, upper: 55.09649499 },
    },
    {
      title: 'Small company survey',
      inputs: { n: 200, population: 800, level: 90, proportion: 50 },
      outputs: { margin: 5.03946576 },
    },
    {
      title: 'Everyone surveyed',
      inputs: { n: 300, population: 300, proportion: 50 },
      outputs: { margin: 0 },
    },
  ],
  refusals: [{ inputs: { n: 500, population: 100 }, message: 'exceed' }],
});
