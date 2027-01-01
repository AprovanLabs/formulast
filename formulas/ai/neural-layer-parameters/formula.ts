import { check, defineFormula, f } from 'formulast';

const TYPES = {
  dense: 'Dense (linear)',
  conv1d: 'Conv 1D',
  conv2d: 'Conv 2D',
  conv3d: 'Conv 3D',
  depthwise: 'Depthwise conv 2D',
  embedding: 'Embedding',
  attention: 'Self-attention',
  transformer: 'Transformer block',
  rnn: 'RNN',
  gru: 'GRU',
  lstm: 'LSTM',
  norm: 'Norm (batch or layer)',
} as const;
type Kind = keyof typeof TYPES;

export default defineFormula({
  title: 'Neural network parameters',
  summary:
    'Counts the trainable weights in each layer of a neural network and the memory they take.',
  about:
    'List the layers of a model to size it before training. For dense and recurrent layers give input and output features; for convolutions give channels and a square kernel; for embeddings give vocabulary size and dimension. Self-attention and transformer blocks take the model width and the feed-forward width, with four attention projections, two feed-forward layers, and two layer norms. Depthwise convolution keeps one filter per input channel. Recurrent layers count two bias vectors, as PyTorch does. Gated feed-forward layers such as SwiGLU need about 1.5 times the feed-forward share.',
  tags: [
    'parameters',
    'model size',
    'weights',
    'neural network',
    'lstm',
    'transformer',
    'cnn',
    'dense layer',
    'trainable parameters',
    'how many parameters in a layer',
  ],
  equation:
    'dense = in × out + out\nconv2d = in × out × k² + out\nLSTM = 4 × ((in + out) × out + 2 out)\nattention = 4 × (d² + d)\ntransformer = attention + 2 d·ff + ff + d + 4d',
  sources: [
    {
      title: 'Vaswani et al., Attention Is All You Need (2017)',
      url: 'https://arxiv.org/abs/1706.03762',
    },
  ],
  inputs: {
    layers: f.table({
      label: 'Layers',
      min: 1,
      max: 50,
      help: 'Kernel applies to convolutions. Repeat multiplies a layer.',
      columns: {
        type: f.choice<Kind>({ label: 'Type', options: TYPES }),
        input: f.integer({ label: 'In', min: 1, max: 1e8 }),
        output: f.integer({ label: 'Out', min: 1, max: 1e8 }),
        kernel: f.optional(f.integer({ label: 'Kernel', min: 1, max: 1000 })),
        repeat: f.optional(f.integer({ label: 'Repeat', min: 1, max: 10000 })),
      },
    }),
    bias: f.boolean({ label: 'Include biases', default: true }),
    bytes: f.choice({
      label: 'Precision',
      default: 'fp32',
      options: { fp32: 'FP32 (4 bytes)', fp16: 'FP16 or BF16 (2 bytes)', int8: 'INT8 (1 byte)' },
    }),
  },
  outputs: {
    total: f.integer({ label: 'Total parameters' }),
    memory: f.number({ label: 'Weight memory', unit: 'MiB' }),
    training: f.number({
      label: 'Training memory with Adam',
      unit: 'MiB',
      help: '16 bytes per parameter for mixed-precision Adam, before activations.',
    }),
    breakdown: f.table({
      label: 'By layer',
      columns: {
        layer: f.text({ label: 'Layer' }),
        params: f.integer({ label: 'Parameters' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
      },
    }),
  },
  compute: ({ layers, bias, bytes }) => {
    const b = bias ? 1 : 0;
    const rows = layers.map((l, i) => {
      const { input: n, output: m, type } = l;
      const conv = type.startsWith('conv') || type === 'depthwise';
      check(
        !conv || l.kernel !== null,
        `Row ${i + 1}: give the convolution a kernel size.`,
        'layers',
      );
      const k = l.kernel ?? 1;
      const dense = (x: number, y: number) => x * y + b * y;
      const attn = 4 * dense(n, n);
      const rnn = (g: number) => g * ((n + m) * m + 2 * b * m);
      const one: Record<Kind, number> = {
        dense: dense(n, m),
        conv1d: dense(n * k, m),
        conv2d: dense(n * k * k, m),
        conv3d: dense(n * k ** 3, m),
        depthwise: dense(k * k, n),
        embedding: n * m,
        attention: attn,
        transformer: attn + dense(n, m) + dense(m, n) + 4 * n,
        rnn: rnn(1),
        gru: rnn(3),
        lstm: rnn(4),
        norm: 2 * n,
      };
      const r = l.repeat ?? 1;
      const dims =
        type === 'attention' || type === 'norm' || type === 'depthwise' ? `${n}` : `${n} → ${m}`;
      return { layer: `${TYPES[type]} ${dims}${r > 1 ? ` × ${r}` : ''}`, params: one[type] * r };
    });
    const total = rows.reduce((t, r) => t + r.params, 0);
    const size = { fp32: 4, fp16: 2, int8: 1 }[bytes];
    return {
      total,
      memory: (total * size) / 2 ** 20,
      training: (total * 16) / 2 ** 20,
      breakdown: rows.map((r) => ({ ...r, share: (r.params / total) * 100 })),
    };
  },
  examples: [
    {
      title: 'GPT-2 small',
      inputs: {
        layers: [
          { type: 'embedding', input: 50257, output: 768, kernel: null, repeat: null },
          { type: 'embedding', input: 1024, output: 768, kernel: null, repeat: null },
          { type: 'transformer', input: 768, output: 3072, repeat: 12, kernel: null },
          { type: 'norm', input: 768, output: 768, kernel: null, repeat: null },
        ],
      },
      outputs: {
        total: 124439808,
        memory: 474.7001953,
        breakdown: [
          { params: 38597376 },
          { params: 786432 },
          { params: 85054464 },
          { params: 1536 },
        ],
      },
    },
    {
      title: 'LeNet-style CNN',
      inputs: {
        layers: [
          { type: 'conv2d', input: 1, output: 6, kernel: 5, repeat: null },
          { type: 'conv2d', input: 6, output: 16, kernel: 5, repeat: null },
          { type: 'dense', input: 256, output: 120, kernel: null, repeat: null },
          { type: 'dense', input: 120, output: 10, kernel: null, repeat: null },
        ],
      },
      outputs: {
        total: 34622,
        breakdown: [{ params: 156 }, { params: 2416 }, { params: 30840 }, { params: 1210 }],
      },
    },
    {
      title: 'Recurrent layers',
      inputs: {
        layers: [
          { type: 'lstm', input: 10, output: 20, kernel: null, repeat: null },
          { type: 'gru', input: 10, output: 20, kernel: null, repeat: null },
          { type: 'rnn', input: 10, output: 20, kernel: null, repeat: null },
        ],
      },
      outputs: { breakdown: [{ params: 2560 }, { params: 1920 }, { params: 640 }] },
    },
    {
      title: 'No biases, half precision',
      inputs: {
        layers: [
          { type: 'dense', input: 1024, output: 1024, kernel: null, repeat: null },
          { type: 'depthwise', input: 32, output: 32, kernel: 3, repeat: null },
        ],
        bias: false,
        bytes: 'fp16',
      },
      outputs: { total: 1048864, memory: 2.000549316 },
    },
  ],
  refusals: [
    {
      inputs: { layers: [{ type: 'conv2d', input: 3, output: 8, kernel: null, repeat: null }] },
      message: 'kernel size',
    },
  ],
});
