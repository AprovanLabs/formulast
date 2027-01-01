import { check, defineFormula, f } from 'formulast';

type Kind = 'cosine' | 'linear' | 'constant' | 'step' | 'exponential' | 'invsqrt' | 'wsd';

const DECAY = { schedule: ['step', 'exponential'] };

export default defineFormula({
  title: 'Learning rate schedule',
  summary: 'Gives the learning rate at any training step and draws the whole schedule.',
  about:
    'Most training runs ramp the learning rate up linearly during warmup and then decay it. Cosine and linear decay glide from the peak to the minimum over the remaining steps. Warmup-stable-decay holds the peak and decays linearly over the final fifth. Step decay multiplies by the decay factor every interval, and exponential decay does the same smoothly. Inverse square root follows the original transformer schedule. Step and exponential schedules stop falling at the minimum.',
  tags: [
    'learning rate',
    'cosine annealing',
    'warmup',
    'scheduler',
    'lr decay',
    'training',
    'optimizer',
    'step decay',
    'what is my learning rate now',
  ],
  equation:
    'warmup: lr = peak × step ÷ warmup\ncosine: lr = min + ½ (peak − min)(1 + cos(π × progress))\nstep: lr = peak × γ^floor(t ÷ interval)\ninv. sqrt: lr = peak × √(warmup ÷ step)',
  sources: [
    {
      title: 'Loshchilov and Hutter, SGDR: Stochastic Gradient Descent with Warm Restarts (2017)',
      url: 'https://arxiv.org/abs/1608.03983',
    },
    {
      title: 'Vaswani et al., Attention Is All You Need (2017)',
      url: 'https://arxiv.org/abs/1706.03762',
    },
  ],
  inputs: {
    schedule: f.choice<Kind>({
      label: 'Schedule',
      default: 'cosine',
      options: {
        cosine: 'Cosine decay',
        linear: 'Linear decay',
        wsd: 'Warmup-stable-decay',
        constant: 'Constant',
        step: 'Step decay',
        exponential: 'Exponential decay',
        invsqrt: 'Inverse square root',
      },
    }),
    peak: f.number({ label: 'Peak learning rate', min: 1e-10, max: 10, step: 0.0001 }),
    totalSteps: f.integer({ label: 'Total steps', min: 1, max: 1e9, step: 100 }),
    step: f.integer({ label: 'Current step', min: 0, max: 1e9, step: 100 }),
    warmup: f.integer({ label: 'Warmup steps', min: 0, max: 1e9, step: 100, default: 0 }),
    minimum: f.number({
      label: 'Minimum learning rate',
      min: 0,
      max: 10,
      step: 0.00001,
      default: 0,
      when: { schedule: ['cosine', 'linear', 'wsd', 'step', 'exponential', 'invsqrt'] },
    }),
    gamma: f.number({
      label: 'Decay factor',
      min: 0.01,
      max: 1,
      step: 0.05,
      default: 0.5,
      when: DECAY,
    }),
    interval: f.integer({
      label: 'Decay interval',
      unit: 'steps',
      min: 1,
      max: 1e9,
      default: 1000,
      when: DECAY,
    }),
  },
  outputs: {
    rate: f.number({ label: 'Learning rate' }),
    share: f.percent({ label: 'Share of peak', decimals: 1 }),
    phase: f.text({ label: 'Phase' }),
    average: f.number({ label: 'Average over training' }),
    curve: f.table({
      label: 'Schedule',
      max: 400,
      columns: { at: f.integer({ label: 'Step' }), lr: f.number({ label: 'Learning rate' }) },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 'at', y: ['lr'], title: 'Learning rate over training' },
  compute: ({ schedule, peak, totalSteps: T, step, warmup: W, minimum: lo, gamma, interval }) => {
    check(W < T, 'Warmup must be shorter than the total number of steps.', 'warmup');
    check(step <= T, 'The current step cannot pass the total.', 'step');
    check(lo <= peak, 'The minimum cannot exceed the peak.', 'minimum');
    const D = T - W;
    const at = (s: number) => {
      if (s < W) return (peak * s) / W;
      const t = s - W;
      const x = t / D;
      switch (schedule) {
        case 'cosine':
          return lo + 0.5 * (peak - lo) * (1 + Math.cos(Math.PI * x));
        case 'linear':
          return peak + (lo - peak) * x;
        case 'wsd':
          return x <= 0.8 ? peak : peak + ((lo - peak) * (x - 0.8)) / 0.2;
        case 'constant':
          return peak;
        case 'step':
          return Math.max(lo, peak * gamma ** Math.floor(t / interval));
        case 'exponential':
          return Math.max(lo, peak * gamma ** (t / interval));
        default: {
          const w = Math.max(W, 1);
          return Math.max(lo, peak * Math.sqrt(w / Math.max(s, 1)));
        }
      }
    };
    const pts = new Set<number>([0, W, step, T]);
    const n = Math.min(100, T);
    for (let i = 0; i <= n; i++) pts.add(Math.round((T * i) / n));
    if (schedule === 'wsd') pts.add(Math.round(W + 0.8 * D));
    if (schedule === 'step')
      for (let k = 1; k <= 100 && W + k * interval <= T; k++) {
        pts.add(W + k * interval - 1);
        pts.add(W + k * interval);
      }
    // Midpoint average over 1000 slices.
    let avg = 0;
    for (let i = 0; i < 1000; i++) avg += at(((i + 0.5) * T) / 1000);
    const rate = at(step);
    const phase =
      step < W
        ? 'Warmup'
        : schedule === 'constant' || (schedule === 'wsd' && step - W <= 0.8 * D)
          ? 'Steady'
          : 'Decay';
    return {
      rate,
      share: (rate / peak) * 100,
      phase,
      average: avg / 1000,
      curve: [...pts].sort((a, b) => a - b).map((s) => ({ at: s, lr: at(s) })),
    };
  },
  examples: [
    {
      title: 'Cosine decay with warmup',
      inputs: { peak: 0.0003, totalSteps: 10000, step: 4000, warmup: 1000, minimum: 0.00003 },
      outputs: { rate: 0.0002325, phase: 'Decay' },
      tolerance: 1e-12,
    },
    {
      title: 'Halfway through warmup',
      inputs: { peak: 0.001, totalSteps: 1000, step: 50, warmup: 100 },
      outputs: { rate: 0.0005, share: 50, phase: 'Warmup' },
    },
    {
      title: 'Linear decay',
      inputs: { schedule: 'linear', peak: 0.1, totalSteps: 1000, step: 250 },
      outputs: { rate: 0.075, average: 0.05 },
    },
    {
      title: 'Step decay',
      inputs: {
        schedule: 'step',
        peak: 0.1,
        totalSteps: 10000,
        step: 3500,
        gamma: 0.1,
        interval: 1500,
      },
      outputs: { rate: 0.001 },
    },
    {
      title: 'Transformer inverse square root',
      inputs: { schedule: 'invsqrt', peak: 0.0007, totalSteps: 100000, step: 16000, warmup: 4000 },
      outputs: { rate: 0.00035 },
    },
    {
      title: 'Exponential decay',
      inputs: {
        schedule: 'exponential',
        peak: 0.2,
        totalSteps: 2000,
        step: 500,
        gamma: 0.25,
        interval: 1000,
      },
      outputs: { rate: 0.1 },
    },
    {
      title: 'Warmup-stable-decay',
      inputs: { schedule: 'wsd', peak: 0.01, totalSteps: 1000, step: 900 },
      outputs: { rate: 0.005 },
    },
    {
      title: 'Constant rate',
      inputs: { schedule: 'constant', peak: 0.01, totalSteps: 100, step: 60 },
      outputs: { rate: 0.01, average: 0.01, phase: 'Steady' },
    },
  ],
  refusals: [
    {
      inputs: { peak: 0.1, totalSteps: 100, step: 10, warmup: 100 },
      message: 'Warmup must be shorter',
    },
  ],
});
