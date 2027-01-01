import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Roofline model',
  summary:
    'Tells whether a computation is limited by compute or by memory bandwidth, and how fast it can run.',
  about:
    'Arithmetic intensity is the number of floating-point operations done per byte moved to or from memory. Below the ridge point, which is peak compute divided by bandwidth, the processor waits on memory. Above it, arithmetic is the limit. Enter the totals for any kernel or the shape of a matrix multiplication, which counts each operand read once and the result written once. The result is an upper bound on speed. Use the dense peak for the precision and units the kernel actually runs on.',
  tags: [
    'roofline',
    'arithmetic intensity',
    'operational intensity',
    'memory bound',
    'compute bound',
    'ridge point',
    'matmul flops',
    'is my kernel memory bound',
  ],
  equation:
    'intensity I = FLOPs ÷ bytes\nridge point = peak FLOP/s ÷ bytes/s\nattainable = min(peak, I × bandwidth)\ntime = max(FLOPs ÷ peak, bytes ÷ bandwidth)\nmatmul (M×K)(K×N): FLOPs = 2MKN, bytes = (MK + KN + MN) × bytes per value',
  sources: [
    {
      title:
        'Williams, Waterman, and Patterson, Roofline: an insightful visual performance model for multicore architectures (2009)',
      url: 'https://doi.org/10.1145/1498765.1498785',
    },
    {
      title: 'Austin et al., How to Scale Your Model, All About Rooflines (2025)',
      url: 'https://jax-ml.github.io/scaling-book/roofline/',
    },
  ],
  inputs: {
    kind: f.choice({
      label: 'Workload',
      default: 'matmul',
      options: { matmul: 'Matrix multiplication', custom: 'Known FLOPs and bytes' },
    }),
    m: f.integer({
      label: 'Rows M (batch or tokens)',
      min: 1,
      max: 1e9,
      default: 64,
      when: { kind: 'matmul' },
    }),
    k: f.integer({
      label: 'Inner size K',
      min: 1,
      max: 1e9,
      default: 4096,
      when: { kind: 'matmul' },
    }),
    n: f.integer({ label: 'Columns N', min: 1, max: 1e9, default: 4096, when: { kind: 'matmul' } }),
    width: f.number({
      label: 'Bytes per value',
      unit: 'bytes',
      min: 0.25,
      max: 16,
      default: 2,
      when: { kind: 'matmul' },
    }),
    gflops: f.number({
      label: 'Operations',
      unit: 'GFLOP',
      min: 1e-6,
      max: 1e12,
      default: 1000,
      when: { kind: 'custom' },
    }),
    gbytes: f.number({
      label: 'Memory traffic',
      unit: 'GB',
      min: 1e-6,
      max: 1e12,
      default: 10,
      when: { kind: 'custom' },
    }),
    peak: f.number({ label: 'Peak compute', unit: 'TFLOP/s', min: 0.001, max: 1e7, default: 989 }),
    bandwidth: f.number({
      label: 'Memory bandwidth',
      unit: 'GB/s',
      min: 0.1,
      max: 1e8,
      default: 3350,
    }),
  },
  outputs: {
    bound: f.text({ label: 'Limited by' }),
    intensity: f.number({ label: 'Arithmetic intensity', unit: 'FLOP/byte', decimals: 2 }),
    ridge: f.number({ label: 'Ridge point', unit: 'FLOP/byte', decimals: 1 }),
    attainable: f.number({ label: 'Attainable speed', unit: 'TFLOP/s', decimals: 2 }),
    share: f.percent({ label: 'Share of peak compute', decimals: 1 }),
    time: f.number({ label: 'Minimum time', unit: 'ms' }),
    computeTime: f.number({ label: 'Compute time', unit: 'ms' }),
    memoryTime: f.number({ label: 'Memory time', unit: 'ms' }),
    work: f.number({ label: 'Total operations', unit: 'GFLOP' }),
    traffic: f.number({ label: 'Total traffic', unit: 'GB' }),
    minRows: f.optional(f.integer({ label: 'Rows M needed to be compute-bound' })),
    roof: f.table({
      label: 'Roofline',
      columns: {
        at: f.number({ label: 'Intensity', unit: 'FLOP/byte', decimals: 1 }),
        speed: f.number({ label: 'Attainable', unit: 'TFLOP/s', decimals: 2 }),
      },
    }),
  },
  chart: { type: 'line', table: 'roof', x: 'at', y: ['speed'], title: 'Roofline' },
  compute: (i) => {
    const mm = i.kind === 'matmul';
    const flops = mm ? 2 * i.m * i.k * i.n : i.gflops * 1e9;
    const bytes = mm ? (i.m * i.k + i.k * i.n + i.m * i.n) * i.width : i.gbytes * 1e9;
    const peak = i.peak * 1e12;
    const bw = i.bandwidth * 1e9;
    const intensity = flops / bytes;
    const ridge = peak / bw;
    const tc = flops / peak;
    const tm = bytes / bw;
    const att = Math.min(peak, intensity * bw);
    let minRows: number | null = null;
    if (mm) {
      // 2MKN = ridge·w·(M(K+N) + KN)
      const r = ridge * i.width;
      const slack = 2 * i.k * i.n - r * (i.k + i.n);
      if (slack > 0) minRows = Math.ceil((r * i.k * i.n) / slack - 1e-9);
    }
    const end = Math.max(ridge * 2, Math.min(intensity * 1.2, ridge * 6));
    const xs = [0, ridge, end];
    if (intensity < end && intensity !== ridge) xs.push(intensity);
    xs.sort((a, b) => a - b);
    return {
      bound: intensity < ridge ? 'Memory bandwidth' : 'Compute',
      intensity,
      ridge,
      attainable: att / 1e12,
      share: (att / peak) * 100,
      time: Math.max(tc, tm) * 1000,
      computeTime: tc * 1000,
      memoryTime: tm * 1000,
      work: flops / 1e9,
      traffic: bytes / 1e9,
      minRows,
      roof: xs.map((x) => ({ at: x, speed: Math.min(peak, x * bw) / 1e12 })),
    };
  },
  examples: [
    {
      title: 'Decode-sized matmul on an H100',
      inputs: { m: 64, k: 4096, n: 4096 },
      outputs: {
        intensity: 62.06060606,
        ridge: 295.2238806,
        time: 0.01032925612,
        computeTime: 0.002171368704,
        memoryTime: 0.01032925612,
        attainable: 207.9030303,
        bound: 'Memory bandwidth',
        minRows: 345,
      },
    },
    {
      title: 'Training-sized matmul',
      inputs: { m: 8192, k: 4096, n: 14336 },
      outputs: {
        intensity: 2293.76,
        ridge: 295.2238806,
        time: 0.9727731793,
        computeTime: 0.9727731793,
        memoryTime: 0.1252031045,
        attainable: 989,
        bound: 'Compute',
      },
    },
    {
      title: 'One teraflop on an H100',
      inputs: { kind: 'custom', gflops: 1000, gbytes: 1 },
      outputs: {
        intensity: 1000,
        ridge: 295.2238806,
        time: 1.011122346,
        computeTime: 1.011122346,
        memoryTime: 0.2985074627,
        attainable: 989,
        bound: 'Compute',
      },
    },
    {
      title: 'Elementwise kernel on a CPU',
      inputs: { kind: 'custom', gflops: 2, gbytes: 16, peak: 2, bandwidth: 100 },
      outputs: {
        intensity: 0.125,
        ridge: 20,
        time: 160,
        computeTime: 1,
        memoryTime: 160,
        attainable: 0.0125,
        bound: 'Memory bandwidth',
      },
    },
  ],
});
