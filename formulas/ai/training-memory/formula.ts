import { check, defineFormula, f } from 'formulast';
import { GIB, up } from '../_shared/evalkit';

// Bytes per parameter: [weights, gradients, optimizer state].
const SETUPS = {
  adam: [2, 2, 12],
  adam32: [4, 4, 8],
  adam8: [2, 2, 6],
  sgd: [2, 2, 8],
};

export default defineFormula({
  title: 'Training memory',
  summary:
    'Estimates the GPU memory needed to train or fine-tune a model, including activations and sharding.',
  about:
    'Training holds far more than the weights. Mixed-precision Adam keeps 16-bit weights and gradients plus a 32-bit master copy and two moment estimates, 16 bytes per parameter in all. ZeRO and fully sharded data parallelism split these across GPUs in stages. Activations saved for the backward pass depend on sequence length, batch, and width, and are estimated with Korthikanti et al.’s model for transformers. For LoRA, set the trainable share. Frozen weights need no gradients or optimizer state, and the activation estimate is then on the high side. Fragmentation and communication buffers come on top.',
  tags: [
    'training memory',
    'fine-tuning vram',
    'gpu memory',
    'zero',
    'fsdp',
    'activation memory',
    'optimizer states',
    'gradient checkpointing',
    'llm',
    'how much vram to train an llm',
  ],
  equation:
    'model states = (weight + gradient + optimizer bytes) × parameters\nactivations per layer = s·b·h·(34 + 5·a·s ÷ h) bytes\nselective recomputation: 34·s·b·h per layer\nfull recomputation: 2·s·b·h per layer + one full layer',
  sources: [
    {
      title:
        'Rajbhandari et al., ZeRO: Memory Optimizations Toward Training Trillion Parameter Models (2019)',
      url: 'https://arxiv.org/abs/1910.02054',
    },
    {
      title:
        'Korthikanti et al., Reducing Activation Recomputation in Large Transformer Models (2022)',
      url: 'https://arxiv.org/abs/2205.05198',
    },
  ],
  inputs: {
    parameters: f.number({ label: 'Parameters', unit: 'billion', min: 0.0001, max: 100000 }),
    setup: f.choice({
      label: 'Optimizer and precision',
      default: 'adam',
      options: {
        adam: 'Adam, mixed precision (16 bytes)',
        adam32: 'Adam, full 32-bit (16 bytes)',
        adam8: 'Adam with 8-bit moments (10 bytes)',
        sgd: 'SGD with momentum, mixed (12 bytes)',
      },
      help: 'Bytes per parameter for weights, gradients, and optimizer state together.',
    }),
    gpus: f.integer({ label: 'Data-parallel GPUs', min: 1, max: 1000000, default: 1 }),
    stage: f.choice({
      label: 'Sharding',
      default: 'none',
      options: {
        none: 'None (replicated)',
        z1: 'ZeRO-1: optimizer state',
        z2: 'ZeRO-2: plus gradients',
        z3: 'ZeRO-3 or FSDP: plus weights',
      },
    }),
    activations: f.boolean({ label: 'Include transformer activations', default: true }),
    layers: f.integer({
      label: 'Layers',
      min: 1,
      max: 1000,
      default: 32,
      when: { activations: true },
    }),
    hidden: f.integer({
      label: 'Hidden size',
      min: 8,
      max: 1000000,
      default: 4096,
      when: { activations: true },
    }),
    heads: f.integer({
      label: 'Attention heads',
      min: 1,
      max: 10000,
      default: 32,
      when: { activations: true },
    }),
    seq: f.integer({
      label: 'Sequence length',
      unit: 'tokens',
      min: 1,
      max: 1e7,
      default: 2048,
      when: { activations: true },
    }),
    batch: f.integer({
      label: 'Micro-batch per GPU',
      min: 1,
      max: 100000,
      default: 1,
      when: { activations: true },
    }),
    recompute: f.choice({
      label: 'Activation recomputation',
      default: 'selective',
      when: { activations: true },
      options: {
        none: 'None',
        selective: 'Selective or fused attention',
        full: 'Full (gradient checkpointing)',
      },
    }),
    trainable: f.percent({
      label: 'Trainable share of parameters',
      min: 0.001,
      max: 100,
      default: 100,
      advanced: true,
    }),
    frozenBits: f.number({
      label: 'Bits per frozen weight',
      unit: 'bits',
      min: 1,
      max: 32,
      default: 16,
      advanced: true,
      help: 'About 4.1 for QLoRA.',
    }),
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
    perGpu: f.number({ label: 'Memory per GPU', unit: 'GiB', decimals: 2 }),
    weights: f.number({ label: 'Weights', unit: 'GiB', decimals: 2 }),
    gradients: f.number({ label: 'Gradients', unit: 'GiB', decimals: 2 }),
    optimizer: f.number({ label: 'Optimizer state', unit: 'GiB', decimals: 2 }),
    acts: f.optional(f.number({ label: 'Activations', unit: 'GiB', decimals: 2 })),
    fits: f.boolean({ label: 'Fits on each GPU' }),
    states: f.number({ label: 'Model states before sharding', unit: 'GiB', decimals: 2 }),
    needed: f.optional(
      f.integer({
        label: 'GPUs needed with full sharding',
        help: 'The fewest fully sharded GPUs that hold this.',
      }),
    ),
  },
  compute: (i) => {
    check(i.hidden >= i.heads, 'The hidden size must be at least the number of heads.', 'heads');
    const [wb, gb, ob] = SETUPS[i.setup];
    const n = (i.parameters * 1e9) / GIB;
    const t = i.trainable / 100;
    const w = n * (t * wb + (1 - t) * (i.frozenBits / 8));
    const g = n * t * gb;
    const o = n * t * ob;
    const level = { none: 0, z1: 1, z2: 2, z3: 3 }[i.stage];
    const weights = level >= 3 ? w / i.gpus : w;
    const gradients = level >= 2 ? g / i.gpus : g;
    const optimizer = level >= 1 ? o / i.gpus : o;
    let acts = 0;
    if (i.activations) {
      const sbh = i.seq * i.batch * i.hidden;
      const lean = 34 * sbh;
      const bytes =
        i.recompute === 'none'
          ? i.layers * (lean + 5 * i.heads * i.seq * i.seq * i.batch)
          : i.recompute === 'selective'
            ? i.layers * lean
            : i.layers * 2 * sbh + lean;
      acts = bytes / GIB;
    }
    const perGpu = weights + gradients + optimizer + acts;
    const states = w + g + o;
    return {
      perGpu,
      weights,
      gradients,
      optimizer,
      acts: i.activations ? acts : null,
      fits: perGpu <= i.gpu,
      states,
      needed: acts < i.gpu ? Math.max(1, up(states / (i.gpu - acts))) : null,
    };
  },
  examples: [
    {
      title: 'Fine-tuning an 8B model on 8 GPUs',
      inputs: { parameters: 8, gpus: 8, stage: 'z3' },
      outputs: {
        weights: 1.862645149,
        gradients: 1.862645149,
        optimizer: 11.1758709,
        states: 119.2092896,
        perGpu: 23.40116119,
        acts: 8.5,
      },
    },
    {
      title: 'ZeRO paper: 7.5B on 64 GPUs',
      inputs: { parameters: 7.5, gpus: 64, stage: 'z1', activations: false },
      outputs: {
        weights: 13.96983862,
        gradients: 13.96983862,
        optimizer: 1.309672371,
        states: 111.758709,
        perGpu: 29.24934961,
        acts: null,
      },
    },
    {
      title: 'ZeRO paper: 7.5B at stage 2',
      inputs: { parameters: 7.5, gpus: 64, stage: 'z2', activations: false },
      outputs: {
        weights: 13.96983862,
        gradients: 0.2182787284,
        optimizer: 1.309672371,
        states: 111.758709,
        perGpu: 15.49778972,
      },
    },
    {
      title: 'GPT-3 activations without recomputation',
      inputs: {
        parameters: 175,
        gpus: 1024,
        stage: 'z3',
        layers: 96,
        hidden: 12288,
        heads: 96,
        recompute: 'none',
      },
      outputs: {
        weights: 0.3183231456,
        gradients: 0.3183231456,
        optimizer: 1.909938874,
        states: 2607.703209,
        perGpu: 259.0465852,
        acts: 256.5,
      },
    },
    {
      title: 'QLoRA on a 7B model',
      inputs: { parameters: 7, trainable: 0.5, frozenBits: 4, recompute: 'full' },
      outputs: {
        weights: 3.308523446,
        gradients: 0.06519258022,
        optimizer: 0.3911554813,
        states: 3.764871508,
        perGpu: 4.530496508,
        acts: 0.765625,
      },
    },
  ],
});
