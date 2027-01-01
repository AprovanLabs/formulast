import { check, defineFormula, f } from 'formulast';
import { given } from '../_shared/parts';

export default defineFormula({
  title: '555 timer',
  summary:
    'Works out the frequency and duty cycle of a 555 oscillator, or the pulse of a one-shot.',
  about:
    'In astable mode a 555 timer oscillates: the capacitor charges through R1 and R2 and discharges through R2, so the output is high for more than half of each cycle. In monostable mode one trigger gives a single pulse set by R1 and C. Datasheets round the constants to 0.693, 1.44, and 1.1; this uses the exact logarithms behind them. Keep R1 at 1 kΩ or more and expect real timing to vary with component tolerance.',
  tags: [
    '555',
    'ne555',
    'astable',
    'monostable',
    'oscillator',
    'one shot',
    'duty cycle',
    'timer',
    'capacitor',
    'what frequency is my 555 timer',
  ],
  equation:
    't high = ln 2 × (R1 + R2) × C\nt low = ln 2 × R2 × C\nf = 1 ÷ (ln 2 × (R1 + 2R2) × C)\nduty = (R1 + R2) ÷ (R1 + 2R2)\nmonostable pulse = ln 3 × R1 × C',
  sources: [
    {
      title: 'Texas Instruments, xx555 Precision Timers datasheet (SLFS022)',
      url: 'https://www.ti.com/lit/ds/symlink/ne555.pdf',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Mode',
      default: 'astable',
      options: { astable: 'Astable (oscillator)', monostable: 'Monostable (one-shot)' },
    }),
    r1: f.number({ label: 'R1', unit: 'kΩ', min: 0.1, max: 1e5 }),
    r2: given('R2', 'kΩ', 0.1, 1e5, undefined, { mode: 'astable' }),
    capacitance: f.number({ label: 'Capacitance', unit: 'µF', min: 0.0001, max: 1e5 }),
  },
  outputs: {
    frequency: f.optional(f.number({ label: 'Frequency', unit: 'Hz' })),
    duty: f.optional(f.percent({ label: 'Duty cycle', decimals: 1 })),
    high: f.number({
      follows: { mode: { monostable: { label: 'Pulse length' } } },
      label: 'Time high',
      unit: 'ms',
    }),
    low: f.optional(f.number({ label: 'Time low', unit: 'ms' })),
    period: f.optional(f.number({ label: 'Period', unit: 'ms' })),
  },
  compute: ({ mode, r1, r2, capacitance }) => {
    // kΩ × µF = ms
    if (mode === 'monostable')
      return {
        frequency: null,
        duty: null,
        high: Math.log(3) * r1 * capacitance,
        low: null,
        period: null,
      };
    check(r2 !== null, 'Enter R2 for astable mode.', 'r2');
    const high = Math.LN2 * (r1 + r2) * capacitance;
    const low = Math.LN2 * r2 * capacitance;
    const period = high + low;
    return { frequency: 1000 / period, duty: (high / period) * 100, high, low, period };
  },
  examples: [
    {
      title: 'Slow blinker',
      inputs: { r1: 10, r2: 68, capacitance: 10 },
      outputs: { frequency: 0.99, high: 540.65, low: 471.34, duty: 53.42 },
      tolerance: 0.01,
    },
    {
      title: 'Audio tone',
      inputs: { r1: 4.7, r2: 10, capacitance: 0.1 },
      outputs: { frequency: 584.087061, duty: 59.51417 },
    },
    {
      title: 'One-shot pulse',
      inputs: { mode: 'monostable', r1: 100, capacitance: 10 },
      outputs: { high: 1098.61229, frequency: null },
    },
  ],
  refusals: [{ inputs: { r1: 10, capacitance: 1 }, message: 'R2' }],
});
