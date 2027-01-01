import { check, defineFormula, f, mean, sum } from 'formulast';

const meanOf = (label: string) =>
  f.number({ label, follows: { kind: { changes: { label: `${label} (%)` } } } });

export default defineFormula({
  title: 'Geometric and harmonic mean',
  summary: 'Averages growth factors or rates with the geometric and harmonic means.',
  about:
    'The geometric mean suits quantities that multiply, such as growth factors or ratios. The harmonic mean suits rates over equal amounts, such as speeds over equal distances or prices per unit for equal spending. Both need positive values. To average percentage changes like +10% and −5%, switch the input type and enter the percentages; the results come back as percentages. For positive data the harmonic mean is never above the geometric mean, which is never above the arithmetic mean.',
  tags: [
    'geometric mean',
    'harmonic mean',
    'average growth rate',
    'average speed',
    'average return',
    'pythagorean means',
    'mean',
    'how to average growth rates',
  ],
  equation:
    'geometric mean = (x₁ × x₂ × … × xₙ)^(1/n)\nharmonic mean = n ÷ Σ(1 ÷ xᵢ)\nfor percentage changes, x = 1 + r ÷ 100',
  inputs: {
    kind: f.choice({
      label: 'Values are',
      default: 'values',
      options: { values: 'Positive numbers', changes: 'Percentage changes' },
    }),
    values: f.list({
      label: 'Values',
      follows: { kind: { changes: { label: 'Percentage changes' } } },
      of: f.number({ label: 'Value', min: -99.9999, max: 1e12 }),
      min: 1,
      max: 1000,
    }),
  },
  outputs: {
    geometric: meanOf('Geometric mean'),
    harmonic: meanOf('Harmonic mean'),
    arithmetic: meanOf('Arithmetic mean'),
    cumulative: f.optional(f.percent({ label: 'Cumulative change', decimals: 2 })),
  },
  compute: ({ kind, values }) => {
    const pct = kind === 'changes';
    if (!pct)
      check(
        values.every((v) => v >= 1e-100),
        'Every value must be above zero. For gains and losses, choose percentage changes.',
        'values',
      );
    const xs = pct ? values.map((v) => 1 + v / 100) : values;
    const n = xs.length;
    const logSum = sum(xs.map(Math.log));
    const g = Math.exp(logSum / n);
    const h = n / sum(xs.map((v) => 1 / v));
    const a = mean(xs);
    const back = (v: number) => (pct ? (v - 1) * 100 : v);
    const cumulative = pct ? Math.expm1(logSum) * 100 : null;
    check(
      cumulative === null || Number.isFinite(cumulative),
      'The cumulative change is too large to show.',
      'values',
    );
    return { geometric: back(g), harmonic: back(h), arithmetic: back(a), cumulative };
  },
  examples: [
    {
      title: 'Speeds over equal distances',
      inputs: { values: [40, 60] },
      outputs: { harmonic: 48, geometric: 48.98979486, arithmetic: 50, cumulative: null },
    },
    {
      title: 'Yearly growth rates',
      inputs: { kind: 'changes', values: [10, -5, 20, 8] },
      outputs: {
        geometric: 7.877363289,
        harmonic: 7.498511728,
        arithmetic: 8.25,
        cumulative: 35.432,
      },
    },
    {
      title: 'Classic triple',
      inputs: { values: [1, 4, 4] },
      outputs: { geometric: 2.5198421, harmonic: 2, arithmetic: 3 },
    },
  ],
  refusals: [{ inputs: { values: [3, 0, 5] }, message: 'above zero' }],
});
