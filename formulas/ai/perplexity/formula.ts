import { check, defineFormula, f, mean } from 'formulast';
import { vector } from '../_shared/ml';

export default defineFormula({
  title: 'Perplexity',
  summary: 'Converts a language model’s loss or token probabilities into perplexity.',
  about:
    'Perplexity is the exponential of the average cross-entropy per token. A perplexity of 20 means the model is as unsure as if it were choosing uniformly among 20 tokens at each step, so lower is better. Enter one average loss, or one value per token to average them. Compare perplexities only between models that share a tokenizer and test set, because the size of a token changes the scale.',
  tags: [
    'perplexity',
    'language model',
    'cross entropy',
    'bits per token',
    'evaluation',
    'llm',
    'log likelihood',
    'nlp',
    'what is perplexity',
  ],
  equation:
    'perplexity = exp(mean loss in nats) = 2^(mean loss in bits)\nperplexity = exp(−(1 ÷ N) Σ ln p(tokenᵢ))',
  sources: [
    {
      title:
        'Jelinek et al., Perplexity—a measure of the difficulty of speech recognition tasks (1977)',
      url: 'https://doi.org/10.1121/1.2016299',
    },
  ],
  inputs: {
    kind: f.choice({
      label: 'Values are',
      default: 'nats',
      options: {
        nats: 'Cross-entropy loss (nats)',
        bits: 'Cross-entropy loss (bits)',
        probability: 'Token probabilities',
        logprob: 'Token log-probabilities (natural log)',
      },
    }),
    values: vector('Cross-entropy loss in nats', {
      lo: -1000,
      hi: 1000,
      help: 'One average, or one value per token.',
      follows: {
        kind: {
          bits: { label: 'Cross-entropy loss in bits' },
          probability: { label: 'Token probabilities' },
          logprob: { label: 'Token log-probabilities' },
        },
      },
    }),
    vocabulary: f.optional(
      f.integer({
        label: 'Vocabulary size',
        min: 2,
        max: 1e9,
        help: 'Optional. Compares with uniform guessing.',
      }),
    ),
  },
  outputs: {
    perplexity: f.number({ label: 'Perplexity', decimals: 3 }),
    nats: f.number({ label: 'Cross-entropy', unit: 'nats', decimals: 4 }),
    bits: f.number({ label: 'Bits per token', unit: 'bits', decimals: 4 }),
    probability: f.percent({ label: 'Geometric mean token probability' }),
    reduction: f.optional(f.number({ label: 'Improvement over uniform', unit: '×', decimals: 1 })),
  },
  compute: ({ values, kind, vocabulary }) => {
    let losses: number[];
    if (kind === 'probability') {
      check(
        values.every((p) => p >= 1e-300 && p <= 1),
        'Token probabilities must be above 0 and at most 1.',
        'values',
      );
      losses = values.map((p) => -Math.log(p));
    } else if (kind === 'logprob') {
      check(
        values.every((v) => v <= 0),
        'Log-probabilities are zero or negative.',
        'values',
      );
      losses = values.map((v) => -v);
    } else {
      check(
        values.every((v) => v >= 0),
        'Cross-entropy loss cannot be negative.',
        'values',
      );
      losses = kind === 'bits' ? values.map((v) => v * Math.LN2) : values;
    }
    const nats = mean(losses);
    check(nats < 700, 'That loss is too large to express as a perplexity.', 'values');
    const perplexity = Math.exp(nats);
    return {
      perplexity,
      nats,
      bits: nats / Math.LN2,
      probability: 100 / perplexity,
      reduction: vocabulary === null ? null : vocabulary / perplexity,
    };
  },
  examples: [
    {
      title: 'Validation loss of an LLM',
      inputs: { values: [2.3], vocabulary: 50000 },
      outputs: { perplexity: 9.974182455, bits: 3.318198594, reduction: 5012.942186 },
    },
    {
      title: 'From token probabilities',
      inputs: { kind: 'probability', values: [0.25, 0.5, 0.125, 0.8] },
      outputs: { perplexity: 2.990697562 },
    },
    {
      title: 'Ten equally likely tokens',
      inputs: { kind: 'bits', values: [3.321928095] },
      outputs: { perplexity: 10, probability: 10 },
    },
    {
      title: 'From log-probabilities',
      inputs: { kind: 'logprob', values: [-0.5, -1.5, -4] },
      outputs: { nats: 2, perplexity: 7.389056099 },
    },
  ],
  refusals: [{ inputs: { kind: 'probability', values: [0, 0.5] }, message: 'above 0' }],
});
