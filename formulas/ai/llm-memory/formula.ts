import { defineFormula, f } from 'formulast';
import { ceilSafe, GIB } from '../_shared/ml';

export default defineFormula({
  title: 'LLM inference memory',
  summary: 'Estimates the GPU memory a language model needs for its weights and KV cache.',
  about:
    'Serving a transformer takes memory for the weights plus a key-value cache that grows with every token in context. Weights need parameter count times bits per weight; for mixture-of-experts models use the total parameter count. The cache holds one key and one value per layer, KV head, and token. Grouped-query models have fewer KV heads than attention heads, which shrinks it. Find layers, KV heads, and head dimension in the model’s config. The overhead covers activations and runtime buffers. Sliding-window and latent attention use less than this.',
  tags: [
    'llm',
    'vram',
    'gpu memory',
    'kv cache',
    'quantization',
    'inference',
    'transformer',
    'gqa',
    'model size',
    'how much vram does an llm need',
  ],
  equation:
    'weights = parameters × bits ÷ 8\nKV cache = 2 × layers × KV heads × head dim × bytes × tokens × batch',
  sources: [
    {
      title: 'Pope et al., Efficiently Scaling Transformer Inference (2022)',
      url: 'https://arxiv.org/abs/2211.05102',
    },
    {
      title: 'Ainslie et al., GQA: Training Generalized Multi-Query Transformer Models (2023)',
      url: 'https://arxiv.org/abs/2305.13245',
    },
  ],
  inputs: {
    parameters: f.number({ label: 'Parameters', unit: 'billion', min: 0.001, max: 100000 }),
    bits: f.number({
      label: 'Bits per weight',
      unit: 'bits',
      min: 1,
      max: 32,
      step: 0.5,
      default: 16,
      help: '16 for FP16 or BF16, 8 for INT8, about 4.5 for 4-bit with scales.',
    }),
    layers: f.integer({ label: 'Layers', min: 1, max: 1000 }),
    kvHeads: f.integer({ label: 'KV heads', min: 1, max: 1024 }),
    headDim: f.integer({ label: 'Head dimension', min: 1, max: 4096, default: 128 }),
    context: f.integer({
      label: 'Context length',
      unit: 'tokens',
      min: 1,
      max: 1e8,
      step: 1024,
      default: 8192,
    }),
    batch: f.integer({ label: 'Concurrent sequences', min: 1, max: 100000, default: 1 }),
    cacheBits: f.number({
      label: 'Bits per cached value',
      unit: 'bits',
      min: 2,
      max: 32,
      default: 16,
      advanced: true,
    }),
    overhead: f.percent({ label: 'Overhead', min: 0, max: 200, default: 10, advanced: true }),
    gpu: f.number({
      label: 'Memory per GPU',
      unit: 'GiB',
      min: 1,
      max: 100000,
      default: 80,
      advanced: true,
    }),
  },
  outputs: {
    total: f.number({ label: 'Total memory', unit: 'GiB', decimals: 2 }),
    weights: f.number({ label: 'Weights', unit: 'GiB', decimals: 2 }),
    cache: f.number({ label: 'KV cache', unit: 'GiB', decimals: 2 }),
    extra: f.number({ label: 'Overhead', unit: 'GiB', decimals: 2 }),
    perToken: f.number({ label: 'KV cache per token', unit: 'KiB', decimals: 1 }),
    gpus: f.integer({ label: 'GPUs needed' }),
    maxBatch: f.integer({ label: 'Sequences that fit on those GPUs' }),
  },
  compute: (i) => {
    const w = (i.parameters * 1e9 * i.bits) / 8 / GIB;
    const perTok = (2 * i.layers * i.kvHeads * i.headDim * i.cacheBits) / 8;
    const seq = (perTok * i.context) / GIB;
    const kv = seq * i.batch;
    const k = 1 + i.overhead / 100;
    const total = (w + kv) * k;
    const gpus = Math.max(1, ceilSafe(total / i.gpu));
    const room = (gpus * i.gpu) / k - w;
    return {
      total,
      weights: w,
      cache: kv,
      extra: total - w - kv,
      perToken: perTok / 1024,
      gpus,
      maxBatch: Math.max(i.batch, Math.floor((room / seq) * (1 + 1e-12))),
    };
  },
  examples: [
    {
      title: '8B model with grouped-query attention',
      inputs: { parameters: 8, layers: 32, kvHeads: 8, context: 8192, batch: 4 },
      outputs: {
        weights: 14.90116119,
        perToken: 128,
        cache: 4,
        total: 20.79127731,
        gpus: 1,
        maxBatch: 57,
      },
    },
    {
      title: '70B model at 4 bits',
      inputs: {
        parameters: 70,
        bits: 4,
        layers: 80,
        kvHeads: 8,
        context: 32768,
        overhead: 0,
        gpu: 48,
      },
      outputs: { weights: 32.59629011, perToken: 320, cache: 10, gpus: 1 },
    },
    {
      title: 'GPT-3 with full multi-head attention',
      inputs: { parameters: 175, layers: 96, kvHeads: 96, context: 2048, overhead: 0 },
      outputs: { perToken: 4608, cache: 9, gpus: 5 },
    },
  ],
});
