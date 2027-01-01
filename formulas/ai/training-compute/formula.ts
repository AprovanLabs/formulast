import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'LLM training compute',
  summary: 'Estimates the FLOPs, GPU time, and cost of pretraining a transformer language model.',
  about:
    'Training a dense transformer costs about six floating-point operations per parameter per token: two in the forward pass and four in the backward pass. The Chinchilla study found that, for a fixed compute budget, roughly 20 training tokens per parameter is optimal. Models built for cheap inference are often trained on far more. Leave tokens blank to use that ratio. Model FLOPs utilization is the share of peak hardware speed actually achieved, commonly 30–50%. Attention cost at long context and failed runs are not included.',
  tags: [
    'training compute',
    'flops',
    'chinchilla',
    'scaling laws',
    'pretraining',
    'gpu hours',
    'llm',
    'mfu',
    'compute optimal',
    'how long to train an llm',
  ],
  equation:
    'C ≈ 6 × N × D\nChinchilla: D ≈ 20 N, so N_opt = √(C ÷ 120)\ntime = C ÷ (GPUs × peak FLOP/s × utilization)',
  sources: [
    {
      title: 'Kaplan et al., Scaling Laws for Neural Language Models (2020)',
      url: 'https://arxiv.org/abs/2001.08361',
    },
    {
      title: 'Hoffmann et al., Training Compute-Optimal Large Language Models (2022)',
      url: 'https://arxiv.org/abs/2203.15556',
    },
  ],
  inputs: {
    parameters: f.number({ label: 'Parameters', unit: 'billion', min: 0.001, max: 100000 }),
    tokens: f.optional(
      f.number({
        label: 'Training tokens',
        unit: 'billion',
        min: 0.001,
        max: 1e8,
        help: 'Blank uses 20 tokens per parameter.',
      }),
    ),
    gpus: f.integer({ label: 'Accelerators', min: 1, max: 1e7, default: 512 }),
    peak: f.number({
      label: 'Peak speed per accelerator',
      unit: 'TFLOP/s',
      min: 0.1,
      max: 1e7,
      default: 989,
      help: 'Dense speed at your training precision.',
    }),
    mfu: f.percent({ label: 'Model FLOPs utilization', min: 1, max: 100, default: 40 }),
    price: f.money({
      label: 'Price per accelerator-hour',
      min: 0,
      max: 10000,
      step: 0.25,
      default: 2.5,
    }),
  },
  outputs: {
    flops: f.number({ label: 'Training compute', unit: 'FLOPs' }),
    days: f.number({ label: 'Training time', unit: 'days', decimals: 1 }),
    gpuHours: f.number({ label: 'Accelerator hours', unit: 'h', decimals: 0 }),
    cost: f.money({ label: 'Compute cost', decimals: 0 }),
    used: f.number({ label: 'Tokens trained on', unit: 'billion' }),
    ratio: f.number({ label: 'Tokens per parameter', decimals: 1 }),
    optimalParams: f.number({ label: 'Compute-optimal size for this budget', unit: 'billion' }),
    optimalTokens: f.number({ label: 'Compute-optimal tokens for this budget', unit: 'billion' }),
  },
  compute: ({ parameters, tokens, gpus, peak, mfu, price }) => {
    const used = tokens ?? parameters * 20;
    const flops = 6 * parameters * 1e9 * used * 1e9;
    const gpuHours = flops / (peak * 1e12 * (mfu / 100)) / 3600;
    const n = Math.sqrt(flops / 120) / 1e9;
    return {
      flops,
      days: gpuHours / gpus / 24,
      gpuHours,
      cost: gpuHours * price,
      used,
      ratio: used / parameters,
      optimalParams: n,
      optimalTokens: n * 20,
    };
  },
  examples: [
    {
      title: '8B model on 15T tokens',
      inputs: { parameters: 8, tokens: 15000, gpus: 2048 },
      outputs: { flops: 7.2e23, gpuHours: 505561.1729, days: 10.28566839, ratio: 1875 },
    },
    {
      title: 'Chinchilla, 70B on 1.4T',
      inputs: { parameters: 70, tokens: 1400 },
      outputs: { flops: 5.88e23, optimalParams: 70, optimalTokens: 1400 },
    },
    {
      title: 'GPT-3 scale on A100s',
      inputs: { parameters: 175, tokens: 300, gpus: 1024, peak: 312, mfu: 50, price: 2 },
      outputs: { flops: 3.15e23, cost: 1121794.872, optimalParams: 51.23475383 },
    },
    {
      title: 'Default token budget',
      inputs: { parameters: 1 },
      outputs: { used: 20, flops: 1.2e20 },
    },
  ],
});
