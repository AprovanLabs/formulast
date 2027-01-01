import { check, defineFormula, f, sum } from 'formulast';
import { softmax, vector } from '../_shared/ml';

const ONE = { kind: ['probabilities', 'logits'] };

export default defineFormula({
  title: 'Cross-entropy loss',
  summary:
    'Measures how strongly a classifier is penalized for the probability it gave the right answer.',
  about:
    'Cross-entropy, also called log loss, is the negative logarithm of the probability assigned to the correct class. Confident mistakes cost the most. Score one multiclass prediction from its probabilities or raw logits, or average over a batch by listing the probability each example gave its true class. Label smoothing spreads a little of the target over the other classes. Probabilities are clipped away from 0 and 1 so the loss stays finite; logits avoid clipping altogether.',
  tags: [
    'cross entropy',
    'log loss',
    'loss function',
    'negative log likelihood',
    'nll',
    'classification',
    'label smoothing',
    'evaluation',
    'how to calculate log loss',
  ],
  equation:
    'loss = −ln p(true class)\nwith smoothing ε over K classes: −(1 − ε) ln p(true) − (ε ÷ K) Σ ln pᵢ\nfrom logits: loss = ln Σ exp(zⱼ) − z(true)',
  sources: [
    {
      title: 'Szegedy et al., Rethinking the Inception Architecture for Computer Vision (2016)',
      url: 'https://arxiv.org/abs/1512.00567',
    },
  ],
  inputs: {
    kind: f.choice({
      label: 'Values are',
      default: 'probabilities',
      options: {
        probabilities: 'Class probabilities for one example',
        logits: 'Class logits for one example',
        batch: 'True-class probability of each example',
      },
    }),
    values: vector('Class probabilities', {
      lo: -1e6,
      hi: 1e6,
      follows: {
        kind: {
          logits: { label: 'Class logits' },
          batch: { label: 'True-class probabilities' },
        },
      },
    }),
    trueClass: f.integer({
      label: 'True class (from 1)',
      min: 1,
      max: 1000,
      default: 1,
      when: ONE,
    }),
    smoothing: f.number({
      label: 'Label smoothing',
      min: 0,
      max: 1,
      step: 0.05,
      default: 0,
      advanced: true,
      when: ONE,
    }),
  },
  outputs: {
    loss: f.number({ label: 'Cross-entropy loss', unit: 'nats', decimals: 4 }),
    bits: f.number({ label: 'Loss in bits', unit: 'bits', decimals: 4 }),
    probability: f.percent({
      label: 'Probability of the true class',
      decimals: 2,
      follows: { kind: { batch: { label: 'Geometric mean true-class probability' } } },
    }),
    baseline: f.optional(
      f.number({ label: 'Loss of uniform guessing', unit: 'nats', decimals: 4 }),
    ),
    correct: f.optional(f.boolean({ label: 'Top class is correct' })),
  },
  compute: ({ kind, values, trueClass, smoothing }) => {
    const EPS = 1e-15;
    const clip = (p: number) => Math.min(1 - EPS, Math.max(EPS, p));
    if (kind !== 'logits')
      check(
        values.every((v) => v >= 0 && v <= 1),
        'Probabilities lie between 0 and 1. Choose logits for raw scores.',
        'values',
      );
    if (kind === 'batch') {
      const loss = -sum(values.map((p) => Math.log(clip(p)))) / values.length;
      return {
        loss,
        bits: loss / Math.LN2,
        probability: Math.exp(-loss) * 100,
        baseline: null,
        correct: null,
      };
    }
    const K = values.length;
    check(K >= 2, 'Give values for at least two classes.', 'values');
    check(trueClass <= K, `The true class must be between 1 and ${K}.`, 'trueClass');
    let logs: number[];
    if (kind === 'logits') {
      const top = Math.max(...values);
      const lse = Math.log(sum(values.map((v) => Math.exp(v - top))));
      logs = values.map((v) => v - top - lse);
    } else {
      const total = sum(values);
      check(
        Math.abs(total - 1) <= 0.01,
        `Class probabilities should add up to 1, but these add up to ${Number(total.toFixed(4))}.`,
        'values',
      );
      logs = values.map((p) => Math.log(clip(p / total)));
    }
    const t = trueClass - 1;
    const loss = -(1 - smoothing) * logs[t] - (smoothing / K) * sum(logs);
    const p = kind === 'logits' ? softmax(values)[t] : values[t] / sum(values);
    return {
      loss,
      bits: loss / Math.LN2,
      probability: p * 100,
      baseline: Math.log(K),
      correct: values.indexOf(Math.max(...values)) === t,
    };
  },
  examples: [
    {
      title: 'Three-class prediction',
      inputs: { values: [0.1, 0.7, 0.2], trueClass: 2 },
      outputs: { loss: 0.3566749439, probability: 70, baseline: 1.098612289, correct: true },
    },
    {
      title: 'From logits',
      inputs: { kind: 'logits', values: [2, 1, 0.1], trueClass: 2 },
      outputs: { loss: 1.417030016, correct: false },
    },
    {
      title: 'With label smoothing',
      inputs: { values: [0.8, 0.1, 0.1], trueClass: 1, smoothing: 0.1 },
      outputs: { loss: 0.3617729874 },
    },
    {
      title: 'Batch of four examples',
      inputs: { kind: 'batch', values: [0.9, 0.6, 0.8, 0.3] },
      outputs: { loss: 0.5108256238, baseline: null },
    },
  ],
  refusals: [{ inputs: { values: [0.5, 0.2] }, message: 'add up to 1' }],
});
