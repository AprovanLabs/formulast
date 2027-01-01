import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Inference throughput',
  summary:
    'Bounds the tokens per second and latency of a language model from memory bandwidth and batch size.',
  about:
    'Each generation step reads every weight once and the whole KV cache of every sequence in the batch. With small batches that reading dominates, so adding sequences raises total throughput at little cost in latency. Past the critical batch size the arithmetic in the linear layers takes over. Attention over the cache stays limited by bandwidth. These are best-case bounds that ignore communication between accelerators, kernel overheads, and whether the batch fits in memory. Lower the efficiency to reflect real hardware. The model assumes dense weights; mixture-of-experts models read only some experts per step.',
  tags: [
    'tokens per second',
    'inference speed',
    'llm throughput',
    'decode latency',
    'memory bandwidth',
    'critical batch size',
    'time to first token',
    'llm',
    'how many tokens per second',
  ],
  equation:
    'step = B·KV ÷ bandwidth + max(2·B·N ÷ FLOP/s, weight bytes ÷ bandwidth)\nthroughput = B ÷ step\ncritical batch = (FLOP/s ÷ bandwidth) × bytes per weight ÷ 2\nprefill ≈ max(2·N·tokens ÷ FLOP/s, weight bytes ÷ bandwidth)',
  sources: [
    {
      title: 'Austin et al., How to Scale Your Model, All About Transformer Inference (2025)',
      url: 'https://jax-ml.github.io/scaling-book/inference/',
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
    }),
    batch: f.integer({ label: 'Batch size', unit: 'sequences', min: 1, max: 1000000, default: 1 }),
    kv: f.number({
      label: 'KV cache per token',
      unit: 'kB',
      min: 0,
      max: 1e6,
      default: 131.072,
      help: '2 × layers × KV heads × head size × bytes. 131 kB (128 KiB) suits an 8B model with grouped-query attention.',
    }),
    context: f.integer({
      label: 'Context length',
      unit: 'tokens',
      min: 1,
      max: 1e8,
      default: 4096,
    }),
    bandwidth: f.number({
      label: 'Memory bandwidth per accelerator',
      unit: 'GB/s',
      min: 1,
      max: 1e7,
      default: 3350,
    }),
    peak: f.number({
      label: 'Peak compute per accelerator',
      unit: 'TFLOP/s',
      min: 0.1,
      max: 1e7,
      default: 989,
      help: 'Dense speed at the precision the arithmetic runs in.',
    }),
    chips: f.integer({ label: 'Accelerators sharing the model', min: 1, max: 100000, default: 1 }),
    efficiency: f.percent({
      label: 'Achieved share of peak',
      min: 1,
      max: 100,
      default: 100,
      advanced: true,
      help: 'Applied to both bandwidth and compute.',
    }),
  },
  outputs: {
    throughput: f.number({ label: 'Total throughput', unit: 'tokens/s', decimals: 1 }),
    perUser: f.number({ label: 'Speed per sequence', unit: 'tokens/s', decimals: 1 }),
    step: f.number({ label: 'Time per step', unit: 'ms', decimals: 2 }),
    bound: f.text({ label: 'Linear layers are limited by' }),
    critical: f.number({ label: 'Critical batch size', decimals: 0 }),
    cacheTime: f.number({ label: 'Time reading the KV cache', unit: 'ms', decimals: 2 }),
    linearTime: f.number({ label: 'Time in linear layers', unit: 'ms', decimals: 2 }),
    prefill: f.number({
      label: 'Prefill time for one sequence',
      unit: 'ms',
      decimals: 1,
      help: 'For a prompt as long as the context. Leaves out attention arithmetic.',
    }),
    memory: f.number({ label: 'Weights and KV cache', unit: 'GB', decimals: 1 }),
    curve: f.table({
      label: 'Throughput by batch size',
      columns: {
        size: f.integer({ label: 'Batch size' }),
        total: f.number({ label: 'Total', unit: 'tokens/s', decimals: 0 }),
        each: f.number({ label: 'Per sequence', unit: 'tokens/s', decimals: 1 }),
        ms: f.number({ label: 'Step', unit: 'ms', decimals: 2 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'size',
    y: ['total'],
    title: 'Total throughput by batch size',
  },
  compute: (i) => {
    const n = i.parameters * 1e9;
    const bytes = (n * i.bits) / 8;
    const kv = i.kv * 1000 * i.context;
    const scale = (i.chips * i.efficiency) / 100;
    const bw = i.bandwidth * 1e9 * scale;
    const fl = i.peak * 1e12 * scale;
    const load = bytes / bw;
    const math = (b: number) => (2 * b * n) / fl;
    const stepOf = (b: number) => (b * kv) / bw + Math.max(math(b), load);
    const step = stepOf(i.batch);
    const critical = ((fl / bw) * i.bits) / 16;
    const top = Math.max(i.batch, Math.min(1e6, Math.ceil(critical * 2)));
    const sizes: number[] = [];
    for (let j = 0; j <= 24; j++) {
      const b = Math.max(1, Math.round((top * j) / 24));
      if (sizes[sizes.length - 1] !== b) sizes.push(b);
    }
    return {
      throughput: i.batch / step,
      perUser: 1 / step,
      step: step * 1000,
      bound: math(i.batch) > load ? 'Compute' : 'Memory bandwidth',
      critical,
      cacheTime: ((i.batch * kv) / bw) * 1000,
      linearTime: Math.max(math(i.batch), load) * 1000,
      prefill: Math.max(math(i.context), load) * 1000,
      memory: (bytes + i.batch * kv) / 1e9,
      curve: sizes.map((b) => {
        const s = stepOf(b);
        return { size: b, total: b / s, each: 1 / s, ms: s * 1000 };
      }),
    };
  },
  examples: [
    {
      title: '8B model on one H100',
      inputs: { parameters: 8, batch: 32 },
      outputs: {
        step: 9.904438562,
        throughput: 3230.874703,
        perUser: 100.9648345,
        critical: 295.2238806,
        cacheTime: 5.128319159,
        linearTime: 4.776119403,
        bound: 'Memory bandwidth',
      },
    },
    {
      title: '30B int8 model, batch of 4',
      inputs: {
        parameters: 30,
        bits: 8,
        kv: 100,
        context: 8192,
        bandwidth: 820,
        peak: 197,
        chips: 16,
        batch: 4,
      },
      outputs: {
        step: 2.536341463,
        throughput: 1577.074719,
        perUser: 394.2686797,
        critical: 120.1219512,
        cacheTime: 0.2497560976,
        linearTime: 2.286585366,
      },
    },
    {
      title: '30B int8 model, batch of 256',
      inputs: {
        parameters: 30,
        bits: 8,
        kv: 100,
        context: 8192,
        bandwidth: 820,
        peak: 197,
        chips: 16,
        batch: 256,
      },
      outputs: {
        step: 20.85748669,
        throughput: 12273.77027,
        perUser: 47.94441511,
        critical: 120.1219512,
        cacheTime: 15.98439024,
        linearTime: 4.873096447,
        bound: 'Compute',
      },
    },
    {
      title: 'Single user on a laptop GPU',
      inputs: { parameters: 8, bits: 4.5, bandwidth: 400, peak: 30, efficiency: 70 },
      outputs: {
        step: 17.98882469,
        throughput: 55.59006869,
        perUser: 55.59006869,
        critical: 21.09375,
        cacheTime: 1.917396114,
        linearTime: 16.07142857,
      },
    },
  ],
});
