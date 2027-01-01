import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'LoRA parameters',
  summary: 'Counts the trainable parameters of a LoRA adapter and the storage it needs.',
  about:
    'LoRA freezes each weight matrix and trains two thin matrices beside it, so adapting a matrix of shape d × k with rank r costs r × (d + k) parameters. Read the layer count, widths, and head counts from the model’s config. Grouped-query attention makes the key and value projections narrower. The update is scaled by alpha ÷ r, or by alpha ÷ √r with rank-stabilized LoRA. Biases, embeddings, and output heads are left out. Training memory for the adapter assumes mixed-precision Adam at 16 bytes per trainable parameter.',
  tags: [
    'lora',
    'qlora',
    'peft',
    'fine-tuning',
    'adapter',
    'trainable parameters',
    'lora rank',
    'rslora',
    'how many params does lora add',
  ],
  equation:
    'parameters per matrix = r × (d_in + d_out)\nkey and value width = KV heads × head size\nscale = α ÷ r (rsLoRA: α ÷ √r)',
  sources: [
    {
      title: 'Hu et al., LoRA: Low-Rank Adaptation of Large Language Models (2021)',
      url: 'https://arxiv.org/abs/2106.09685',
    },
    {
      title: 'Kalajdzievski, A Rank Stabilization Scaling Factor for Fine-Tuning with LoRA (2023)',
      url: 'https://arxiv.org/abs/2312.03732',
    },
  ],
  inputs: {
    rank: f.integer({ label: 'Rank r', min: 1, max: 65536, default: 16 }),
    alpha: f.number({ label: 'Alpha', min: 0.01, max: 1e6, default: 32 }),
    targets: f.choice({
      label: 'Adapted layers',
      default: 'all',
      options: {
        all: 'All attention and MLP projections',
        attention: 'All four attention projections',
        qv: 'Query and value only',
        mlp: 'MLP projections only',
      },
    }),
    layers: f.integer({ label: 'Layers', min: 1, max: 1000 }),
    hidden: f.integer({ label: 'Hidden size', min: 8, max: 1000000 }),
    heads: f.integer({ label: 'Attention heads', min: 1, max: 10000, default: 32 }),
    kvHeads: f.integer({ label: 'KV heads', min: 1, max: 10000, default: 8 }),
    headDim: f.optional(
      f.integer({
        label: 'Head size',
        min: 1,
        max: 65536,
        help: 'Blank uses hidden size ÷ heads.',
      }),
    ),
    mlp: f.integer({
      label: 'MLP intermediate size',
      min: 1,
      max: 1e7,
      default: 14336,
      when: { targets: ['all', 'mlp'] },
    }),
    gated: f.boolean({
      label: 'Gated MLP (three projections)',
      default: true,
      when: { targets: ['all', 'mlp'] },
    }),
    base: f.optional(
      f.number({ label: 'Base model parameters', unit: 'billion', min: 0.0001, max: 100000 }),
    ),
    stable: f.boolean({ label: 'Rank-stabilized scaling', default: false, advanced: true }),
    bits: f.number({
      label: 'Bits per stored weight',
      unit: 'bits',
      min: 2,
      max: 64,
      default: 16,
      advanced: true,
    }),
  },
  outputs: {
    trainable: f.integer({ label: 'Trainable parameters' }),
    share: f.optional(
      f.percent({
        label: 'Share of all parameters',
        decimals: 3,
        help: 'Trainable ÷ (base + trainable).',
      }),
    ),
    size: f.number({ label: 'Adapter file size', unit: 'MiB', decimals: 1 }),
    memory: f.number({ label: 'Adapter training memory', unit: 'MiB', decimals: 1 }),
    scale: f.number({ label: 'Scaling factor', decimals: 3 }),
    perLayer: f.integer({ label: 'Parameters per layer' }),
    parts: f.table({
      label: 'By projection',
      columns: {
        name: f.text({ label: 'Projection' }),
        shape: f.text({ label: 'Shape (in × out)' }),
        count: f.integer({ label: 'Parameters, all layers' }),
      },
    }),
  },
  compute: (i) => {
    check(i.kvHeads <= i.heads, 'There can’t be more KV heads than attention heads.', 'kvHeads');
    check(
      i.headDim !== null || i.hidden % i.heads === 0,
      'Enter a head size, since the heads don’t divide the hidden size.',
      'headDim',
    );
    const d = i.headDim ?? i.hidden / i.heads;
    const h = i.hidden;
    const q = i.heads * d;
    const kv = i.kvHeads * d;
    const m: [string, number, number][] = [];
    if (i.targets !== 'mlp') {
      const four = i.targets !== 'qv';
      m.push(['Query', h, q]);
      if (four) m.push(['Key', h, kv]);
      m.push(['Value', h, kv]);
      if (four) m.push(['Output', q, h]);
    }
    if (i.targets === 'all' || i.targets === 'mlp') {
      if (i.gated) m.push(['MLP gate', h, i.mlp]);
      m.push(['MLP up', h, i.mlp], ['MLP down', i.mlp, h]);
    }
    let perLayer = 0;
    const parts = m.map(([name, a, b]) => {
      const c = i.rank * (a + b);
      perLayer += c;
      return { name, shape: `${a} × ${b}`, count: c * i.layers };
    });
    const trainable = perLayer * i.layers;
    return {
      trainable,
      share: i.base === null ? null : (trainable / (i.base * 1e9 + trainable)) * 100,
      size: (trainable * i.bits) / 8 / 2 ** 20,
      memory: (trainable * 16) / 2 ** 20,
      scale: i.alpha / (i.stable ? Math.sqrt(i.rank) : i.rank),
      perLayer,
      parts,
    };
  },
  examples: [
    {
      title: 'All linear layers of Llama 3 8B',
      inputs: { layers: 32, hidden: 4096, base: 8.03 },
      outputs: { trainable: 41943040, size: 80, scale: 2, share: 0.5196151632 },
    },
    {
      title: 'Query and value on a 7B model',
      inputs: { rank: 8, alpha: 16, targets: 'qv', layers: 32, hidden: 4096, kvHeads: 32 },
      outputs: { trainable: 4194304, scale: 2 },
    },
    {
      title: 'Attention only with rsLoRA',
      inputs: {
        rank: 64,
        alpha: 16,
        targets: 'attention',
        layers: 28,
        hidden: 3584,
        heads: 28,
        kvHeads: 4,
        stable: true,
      },
      outputs: { trainable: 40370176, scale: 2 },
    },
    {
      title: 'MLP of a BERT-sized model',
      inputs: {
        rank: 4,
        targets: 'mlp',
        layers: 12,
        hidden: 768,
        heads: 12,
        kvHeads: 12,
        mlp: 3072,
        gated: false,
      },
      outputs: { trainable: 368640 },
    },
  ],
});
