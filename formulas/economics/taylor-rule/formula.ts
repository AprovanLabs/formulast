import { defineFormula, f } from 'formulast';
import { need, pct, text } from '../_shared/fields';

const pts = (label: string, help?: string) => f.number({ label, help, unit: 'pp', decimals: 2 });

export default defineFormula({
  title: 'Taylor rule',
  summary:
    'Gives the central bank policy rate that the Taylor rule prescribes for given inflation and slack.',
  about:
    'John Taylor’s 1993 rule sets the short-term interest rate from inflation, its gap from target, and the output gap. The balanced-approach rule doubles the weight on the output gap. If you have an unemployment gap instead, it is converted at two points of output per point of unemployment, following Okun’s law. The neutral real rate and the output gap are estimates and vary by source. Central banks treat such rules as reference points only.',
  tags: [
    'taylor rule',
    'policy interest rate',
    'federal funds rate',
    'monetary policy',
    'output gap',
    'balanced approach rule',
    'neutral rate',
    'what should interest rates be',
  ],
  equation:
    'i = r* + π + a(π − π*) + b × gap\nTaylor (1993): a = 0.5, b = 0.5\nbalanced approach: a = 0.5, b = 1\ngap ≈ −2 × (u − u*)',
  sources: [
    {
      title: 'Taylor, Discretion versus policy rules in practice (1993)',
      url: 'https://doi.org/10.1016/0167-2231(93)90009-L',
    },
    {
      title: 'Federal Reserve, Policy Rules and How Policymakers Use Them',
      url: 'https://www.federalreserve.gov/monetarypolicy/policy-rules-and-how-policymakers-use-them.htm',
    },
  ],
  inputs: {
    inflation: f.percent({ label: 'Inflation over the past year', min: -20, max: 200 }),
    slack: f.choice({
      label: 'Measure slack by',
      default: 'output',
      options: { output: 'Output gap', jobs: 'Unemployment gap' },
    }),
    gap: f.optional(
      f.percent({
        label: 'Output gap',
        help: 'Actual output relative to potential. Negative in a slump.',
        min: -50,
        max: 50,
        when: { slack: 'output' },
      }),
    ),
    unemployment: f.optional(
      f.percent({
        label: 'Unemployment rate',
        min: 0,
        max: 60,
        when: { slack: 'jobs' },
      }),
    ),
    natural: f.optional(
      f.percent({
        label: 'Long-run unemployment rate',
        min: 0,
        max: 60,
        when: { slack: 'jobs' },
      }),
    ),
    rule: f.choice({
      label: 'Rule',
      default: 'taylor',
      options: { taylor: 'Taylor (1993)', balanced: 'Balanced approach', custom: 'Custom weights' },
    }),
    weightInflation: f.number({
      label: 'Weight on inflation gap',
      min: 0,
      max: 5,
      step: 0.1,
      default: 0.5,
      when: { rule: 'custom' },
    }),
    weightGap: f.number({
      label: 'Weight on output gap',
      min: 0,
      max: 5,
      step: 0.1,
      default: 0.5,
      when: { rule: 'custom' },
    }),
    target: f.percent({ label: 'Inflation target', min: -5, max: 50, default: 2 }),
    neutral: f.percent({ label: 'Neutral real interest rate', min: -5, max: 20, default: 2 }),
    actual: f.optional(
      f.percent({
        label: 'Current policy rate',
        help: 'Optional, for comparison.',
        min: -5,
        max: 300,
      }),
    ),
  },
  outputs: {
    rate: pct('Prescribed policy rate'),
    real: pct('Implied real rate'),
    outputGap: pct('Output gap used'),
    fromInflation: pts('From the inflation gap'),
    fromGap: pts('From the output gap'),
    difference: f.optional(pts('Current rate minus prescribed')),
    stance: f.optional(text('Current policy')),
    floored: f.optional(pct('Rate with a floor at zero')),
  },
  compute: (i) => {
    const a = i.rule === 'custom' ? i.weightInflation : 0.5;
    const b = i.rule === 'custom' ? i.weightGap : i.rule === 'balanced' ? 1 : 0.5;
    const gap =
      i.slack === 'output'
        ? need(i.gap, 'gap', 'the output gap')
        : -2 *
          (need(i.unemployment, 'unemployment', 'the unemployment rate') -
            need(i.natural, 'natural', 'the long-run unemployment rate'));
    const fi = a * (i.inflation - i.target);
    const fg = b * gap;
    const rate = i.neutral + i.inflation + fi + fg;
    const d = i.actual === null ? null : i.actual - rate;
    return {
      rate,
      real: rate - i.inflation,
      outputGap: gap,
      fromInflation: fi,
      fromGap: fg,
      difference: d,
      stance:
        d === null
          ? null
          : Math.abs(d) < 0.005
            ? 'In line with the rule'
            : d > 0
              ? 'Tighter than the rule'
              : 'Looser than the rule',
      floored: rate < 0 ? 0 : null,
    };
  },
  examples: [
    {
      title: 'Inflation above target',
      inputs: { inflation: 3, gap: 1, actual: 4.5 },
      outputs: {
        rate: 6,
        real: 3,
        fromInflation: 0.5,
        fromGap: 0.5,
        difference: -1.5,
        stance: 'Looser than the rule',
      },
    },
    {
      title: 'On target, as in Taylor’s paper',
      inputs: { inflation: 2, gap: 0 },
      outputs: { rate: 4 },
    },
    {
      title: 'Balanced approach in a recession',
      inputs: { inflation: 1, gap: -6, rule: 'balanced' },
      outputs: { rate: -3.5, floored: 0 },
    },
    {
      title: 'From the unemployment gap',
      inputs: { inflation: 2.5, slack: 'jobs', unemployment: 5, natural: 4, neutral: 1 },
      outputs: { outputGap: -2, rate: 2.75 },
    },
    {
      title: 'Custom weights',
      inputs: { inflation: 4, gap: 2, rule: 'custom', weightInflation: 1, weightGap: 0.25 },
      outputs: { rate: 8.5 },
    },
  ],
  refusals: [{ inputs: { inflation: 2, slack: 'jobs' }, message: 'unemployment rate' }],
});
