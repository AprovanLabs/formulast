import { defineFormula, f } from 'formulast';
import { entropyBits, softmax, vector } from '../_shared/ml';

export default defineFormula({
  title: 'Softmax probabilities',
  summary: 'Turns a list of raw model scores into probabilities that add up to one.',
  about:
    'Softmax is the last step of most classifiers and language models. It exponentiates each score, or logit, and divides by the total, so higher scores get more probability. Temperature rescales the scores first: below 1 sharpens the distribution toward the top choice and above 1 flattens it. The largest score is subtracted before exponentiating, which leaves the result unchanged and avoids overflow.',
  tags: [
    'softmax',
    'logits',
    'temperature',
    'probabilities',
    'classifier',
    'neural network',
    'llm',
    'activation',
    'what does softmax do',
  ],
  equation: 'pᵢ = exp(zᵢ ÷ T) ÷ Σⱼ exp(zⱼ ÷ T)',
  inputs: {
    logits: vector('Scores (logits)', { max: 200, lo: -1e6, hi: 1e6 }),
    temperature: f.number({ label: 'Temperature', min: 0.01, max: 1000, step: 0.1, default: 1 }),
  },
  outputs: {
    top: f.percent({ label: 'Highest probability', decimals: 2 }),
    topIndex: f.integer({ label: 'Position of the top score', help: 'Counting from 1.' }),
    entropy: f.number({ label: 'Entropy', unit: 'bits', decimals: 3 }),
    probabilities: f.list({ label: 'Probabilities', of: f.number({ label: 'Probability' }) }),
    distribution: f.table({
      label: 'Distribution',
      columns: {
        position: f.integer({ label: 'Position' }),
        score: f.number({ label: 'Score' }),
        share: f.percent({ label: 'Probability', decimals: 2 }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'distribution',
    x: 'position',
    y: ['share'],
    title: 'Probability by position',
  },
  compute: ({ logits, temperature }) => {
    const p = softmax(logits, temperature);
    let best = 0;
    for (let i = 1; i < p.length; i++) if (logits[i] > logits[best]) best = i;
    return {
      top: p[best] * 100,
      topIndex: best + 1,
      entropy: entropyBits(p),
      probabilities: p,
      distribution: p.map((v, i) => ({ position: i + 1, score: logits[i], share: v * 100 })),
    };
  },
  examples: [
    {
      title: 'Five-class classifier',
      inputs: { logits: [2, 1, 0.1, 3.2, -0.5] },
      outputs: {
        probabilities: [0.2032664933, 0.07477756396, 0.03040228874, 0.6748685242, 0.01668512982],
        topIndex: 4,
        entropy: 1.381596753,
      },
    },
    {
      title: 'Classic three scores',
      inputs: { logits: [1, 2, 3] },
      outputs: { probabilities: [0.09003057, 0.24472847, 0.66524096] },
    },
    {
      title: 'Warmer temperature',
      inputs: { logits: [1, 2, 3], temperature: 2 },
      outputs: { probabilities: [0.1863237232, 0.3071958857, 0.5064803911] },
    },
    {
      title: 'Huge scores stay finite',
      inputs: { logits: [1000, 1000] },
      outputs: { probabilities: [0.5, 0.5], entropy: 1, topIndex: 1 },
    },
  ],
});
