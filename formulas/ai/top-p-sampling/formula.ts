import { check, defineFormula, f, sum } from 'formulast';
import { numbers } from '../_shared/evalkit';

export default defineFormula({
  title: 'Top-p and top-k sampling',
  summary:
    'Shows which tokens survive top-k, top-p, and min-p truncation and their new probabilities.',
  about:
    'Language model samplers drop unlikely tokens before drawing the next one. Filters run in this order, each on what the previous one left: temperature, top-k, top-p, then min-p. Top-k keeps the k likeliest tokens. Top-p, or nucleus sampling, keeps the smallest set whose probabilities reach p. Min-p keeps tokens at least that fraction as likely as the leader. Survivors are rescaled to sum to one. Other software may apply the filters in a different order. With probabilities as input, temperature has the same effect as on the logits behind them.',
  tags: [
    'top-p',
    'top-k',
    'nucleus sampling',
    'min-p',
    'temperature',
    'sampling',
    'decoding',
    'llm',
    'what is top-p sampling',
  ],
  equation:
    'pᵢ ∝ exp(zᵢ ÷ T)\nnucleus = smallest top set with Σ p ≥ top-p\nmin-p keeps pᵢ ≥ min-p × max p',
  sources: [
    {
      title: 'Holtzman et al., The Curious Case of Neural Text Degeneration (2019)',
      url: 'https://arxiv.org/abs/1904.09751',
    },
    {
      title:
        'Nguyen et al., Turning Up the Heat: Min-p Sampling for Creative and Coherent LLM Outputs (2024)',
      url: 'https://arxiv.org/abs/2407.01082',
    },
  ],
  inputs: {
    kind: f.choice({
      label: 'Values are',
      default: 'probs',
      options: { probs: 'Probabilities or weights', logits: 'Logits' },
    }),
    values: numbers('Values', { max: 200, lo: -1e6, hi: 1e6 }),
    labels: f.list({
      label: 'Token names',
      of: f.text({ label: 'Token', maxLength: 60 }),
      max: 200,
      default: [],
      help: 'Optional, in the same order.',
    }),
    topP: f.number({
      label: 'Top-p',
      min: 0.01,
      max: 1,
      step: 0.05,
      default: 0.9,
      help: '1 turns it off.',
    }),
    topK: f.integer({ label: 'Top-k', min: 0, max: 200, default: 0, help: '0 turns it off.' }),
    minP: f.number({
      label: 'Min-p',
      min: 0,
      max: 1,
      step: 0.01,
      default: 0,
      help: '0 turns it off.',
    }),
    temperature: f.number({ label: 'Temperature', min: 0.01, max: 100, step: 0.1, default: 1 }),
  },
  outputs: {
    kept: f.integer({ label: 'Tokens kept' }),
    mass: f.percent({
      label: 'Probability mass kept',
      decimals: 2,
      help: 'Share of the distribution after temperature.',
    }),
    top: f.percent({ label: 'New probability of the top token', decimals: 2 }),
    entropy: f.number({ label: 'Entropy after truncation', unit: 'bits', decimals: 3 }),
    tokens: f.table({
      label: 'Tokens',
      columns: {
        token: f.text({ label: 'Token' }),
        before: f.percent({ label: 'Before', decimals: 2 }),
        after: f.percent({ label: 'After', decimals: 2 }),
        keep: f.boolean({ label: 'Kept' }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'tokens',
    x: 'token',
    y: ['before', 'after'],
    title: 'Before and after truncation',
  },
  compute: ({ kind, values, labels, topP, topK, minP, temperature }) => {
    check(
      !labels.length || labels.length === values.length,
      'Give one name per value, or none.',
      'labels',
    );
    if (kind === 'probs') {
      check(
        values.every((v) => v >= 0),
        'Probabilities can’t be negative.',
        'values',
      );
      check(sum(values) > 0, 'At least one probability must be above zero.', 'values');
    }
    const z = kind === 'probs' ? values.map((v) => (v > 0 ? Math.log(v) : -Infinity)) : values;
    const hi = Math.max(...z);
    const e = z.map((v) => Math.exp((v - hi) / temperature));
    const s = sum(e);
    const p = e.map((v) => v / s);
    const order = p.map((_, j) => j).sort((a, b) => p[b] - p[a] || a - b);
    let k = topK > 0 ? Math.min(topK, order.length) : order.length;
    while (k > 1 && p[order[k - 1]] === 0) k--;
    let m = sum(order.slice(0, k).map((j) => p[j]));
    if (topP < 1) {
      let acc = 0;
      for (let r = 0; r < k; r++) {
        acc += p[order[r]] / m;
        if (acc >= topP - 1e-12) {
          k = r + 1;
          break;
        }
      }
    }
    const lead = p[order[0]];
    while (k > 1 && p[order[k - 1]] < minP * lead) k--;
    m = sum(order.slice(0, k).map((j) => p[j]));
    let entropy = 0;
    const tokens = order.map((j, r) => {
      const q = r < k ? p[j] / m : 0;
      if (q > 0) entropy -= q * Math.log2(q);
      return { token: labels[j] || `#${j + 1}`, before: p[j] * 100, after: q * 100, keep: r < k };
    });
    return { kept: k, mass: m * 100, top: (lead / m) * 100, entropy, tokens };
  },
  examples: [
    {
      title: 'Next word after “The sky is”',
      inputs: {
        values: [0.4, 0.25, 0.15, 0.1, 0.06, 0.04],
        labels: ['blue', 'clear', 'falling', 'gray', 'dark', 'green'],
      },
      outputs: { kept: 4, mass: 90, top: 44.44444444, entropy: 1.816340114 },
    },
    {
      title: 'Top-k then top-p on logits',
      inputs: {
        kind: 'logits',
        values: [4.1, 2.3, 3.0, 0.5, 1.2, -1, 2.0],
        topK: 4,
        topP: 0.8,
        temperature: 0.7,
      },
      outputs: { kept: 2, mass: 89.04299419, top: 82.79871671, entropy: 0.6622886403 },
    },
    {
      title: 'Min-p only',
      inputs: { values: [0.4, 0.25, 0.15, 0.1, 0.06, 0.04], topP: 1, minP: 0.2 },
      outputs: { kept: 4, mass: 90, top: 44.44444444, entropy: 1.816340114 },
    },
  ],
});
