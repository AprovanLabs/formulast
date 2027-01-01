import { defineFormula, f } from 'formulast';

const gain = (a: number, g: number) => (a >= 1 ? g + 1 : (1 - a ** (g + 1)) / (1 - a));
const speed = (a: number, g: number, c: number) => gain(a, g) / (g * c + 1);

export default defineFormula({
  title: 'Speculative decoding speedup',
  summary:
    'Estimates how much faster generation gets when a small draft model proposes tokens ahead.',
  about:
    'In speculative decoding a cheap draft model guesses γ tokens and the large target model checks them all in one pass. Generation keeps the accepted prefix plus one token from the target, and the output follows the same distribution as before. The acceptance rate α is the chance that a drafted token is accepted, and c is the cost of one draft step relative to one target step. The estimate assumes acceptance is independent from token to token and that checking γ tokens costs the same as generating one, which holds only while decoding is limited by memory bandwidth.',
  tags: [
    'speculative decoding',
    'speculative sampling',
    'draft model',
    'acceptance rate',
    'llm inference',
    'lookahead',
    'how fast is speculative decoding',
  ],
  equation:
    'tokens per target call = (1 − α^(γ+1)) ÷ (1 − α)\nspeedup = (1 − α^(γ+1)) ÷ ((1 − α)(γc + 1))\noperations factor = (1 − α)(γĉ + γ + 1) ÷ (1 − α^(γ+1))',
  sources: [
    {
      title:
        'Leviathan, Kalman, and Matias, Fast Inference from Transformers via Speculative Decoding (2022)',
      url: 'https://arxiv.org/abs/2211.17192',
    },
  ],
  inputs: {
    alpha: f.percent({ label: 'Acceptance rate α', min: 0, max: 100, default: 80 }),
    gamma: f.integer({ label: 'Draft length γ', unit: 'tokens', min: 1, max: 100, default: 5 }),
    cost: f.number({
      label: 'Draft cost c',
      min: 0,
      max: 10,
      step: 0.01,
      default: 0.05,
      help: 'Time of one draft step ÷ time of one target step.',
    }),
    base: f.optional(
      f.number({ label: 'Speed without speculation', unit: 'tokens/s', min: 0.01, max: 1e7 }),
    ),
  },
  outputs: {
    speedup: f.number({ label: 'Expected speedup', unit: '×', decimals: 2 }),
    perCall: f.number({ label: 'Tokens per target call', decimals: 2 }),
    best: f.integer({
      label: 'Best draft length',
      help: 'Searched up to 100. 0 means speculation doesn’t pay.',
    }),
    bestSpeedup: f.number({ label: 'Speedup at the best length', unit: '×', decimals: 2 }),
    ops: f.number({
      label: 'Arithmetic relative to plain decoding',
      unit: '×',
      decimals: 2,
      help: 'Assumes arithmetic cost scales like time cost.',
    }),
    faster: f.optional(
      f.number({ label: 'Speed with speculation', unit: 'tokens/s', decimals: 1 }),
    ),
    curve: f.table({
      label: 'Speedup by draft length',
      columns: {
        length: f.integer({ label: 'Draft length' }),
        factor: f.number({ label: 'Speedup', unit: '×', decimals: 2 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'length',
    y: ['factor'],
    title: 'Speedup by draft length',
  },
  compute: ({ alpha, gamma, cost, base }) => {
    const a = alpha / 100;
    let best = 0;
    let bestSpeedup = 1;
    for (let g = 1; g <= 100; g++) {
      const s = speed(a, g, cost);
      if (s > bestSpeedup) {
        best = g;
        bestSpeedup = s;
      }
    }
    const top = Math.min(100, Math.max(20, gamma, Math.min(best + 5, 40)));
    const curve = [];
    for (let g = 1; g <= top; g++) curve.push({ length: g, factor: speed(a, g, cost) });
    const perCall = gain(a, gamma);
    const speedup = speed(a, gamma, cost);
    return {
      speedup,
      perCall,
      best,
      bestSpeedup,
      ops: (gamma * cost + gamma + 1) / perCall,
      faster: base === null ? null : base * speedup,
      curve,
    };
  },
  examples: [
    {
      title: 'Typical draft model',
      inputs: { alpha: 80, gamma: 5, cost: 0.05, base: 40 },
      outputs: {
        speedup: 2.951424,
        perCall: 3.68928,
        best: 8,
        ops: 1.694097493,
        faster: 118.05696,
      },
    },
    {
      title: 'Free draft, α = 0.6, γ = 2',
      inputs: { alpha: 60, gamma: 2, cost: 0 },
      outputs: { speedup: 1.96, perCall: 1.96, best: 73, ops: 1.530612245 },
    },
    {
      title: 'Free draft, α = 0.9, γ = 10',
      inputs: { alpha: 90, gamma: 10, cost: 0 },
      outputs: { speedup: 6.861894039, perCall: 6.861894039, best: 100, ops: 1.60305594 },
    },
    {
      title: 'Draft too costly to help',
      inputs: { alpha: 30, gamma: 4, cost: 0.5 },
      outputs: { speedup: 0.4750333333, perCall: 1.4251, best: 0, ops: 4.911936004 },
    },
  ],
});
