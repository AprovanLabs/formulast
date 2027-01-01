import { defineFormula, f } from 'formulast';
import { given } from '../_shared/parts';

export default defineFormula({
  title: 'Op-amp gain',
  summary: 'Finds the gain, output voltage, and bandwidth of a basic op-amp amplifier.',
  about:
    'Two resistors set the gain of an ideal op-amp. The inverting circuit flips the signal and presents R1 as its input impedance. The non-inverting circuit keeps the polarity and barely loads the source. The difference circuit amplifies the gap between two inputs, assuming matched resistor pairs. Its two inputs load their sources differently: about R1 on the inverting side and R1 + Rf on the non-inverting side. Give the supply rails to catch clipping and the gain-bandwidth product to estimate bandwidth.',
  tags: [
    'op amp',
    'opamp',
    'operational amplifier',
    'gain',
    'inverting',
    'non-inverting',
    'amplifier',
    'circuit',
    'what is my op amp gain',
  ],
  equation:
    'inverting: G = −Rf ÷ R1\nnon-inverting: G = 1 + Rf ÷ R1\ndifference: G = Rf ÷ R1\nbandwidth ≈ GBW ÷ (1 + Rf/R1)',
  sources: [
    {
      title: 'Analog Devices MT-061, Instrumentation Amplifier (In Amp) Basics',
      url: 'https://www.analog.com/media/en/training-seminars/tutorials/mt-061.pdf',
    },
  ],
  inputs: {
    kind: f.choice({
      label: 'Configuration',
      default: 'nonInverting',
      options: { nonInverting: 'Non-inverting', inverting: 'Inverting', difference: 'Difference' },
    }),
    r1: f.number({
      label: 'Ground resistor R1',
      follows: {
        kind: {
          inverting: { label: 'Input resistor R1' },
          difference: { label: 'Input resistor R1' },
        },
      },
      unit: 'kΩ',
      min: 0.001,
      max: 1e6,
    }),
    rf: f.number({ label: 'Feedback resistor Rf', unit: 'kΩ', min: 0, max: 1e6 }),
    input: f.number({
      label: 'Input voltage',
      unit: 'V',
      min: -1000,
      max: 1000,
      step: 0.1,
      default: 0.5,
      follows: {
        kind: { difference: { label: 'Differential input voltage', help: 'V+ minus V−.' } },
      },
    }),
    rail: f.optional(
      f.number({
        label: 'Output swing limit (±)',
        unit: 'V',
        min: 0.1,
        max: 1000,
        help: 'Largest output the amplifier can reach.',
      }),
    ),
    gbw: given('Gain-bandwidth product', 'MHz', 0.001, 1e5),
  },
  outputs: {
    gain: f.number({ label: 'Voltage gain', unit: 'V/V' }),
    gainDb: f.optional(f.number({ label: 'Gain in decibels', unit: 'dB', decimals: 2 })),
    output: f.number({ label: 'Output voltage', unit: 'V' }),
    clipping: f.optional(f.text({ label: 'Headroom' })),
    bandwidth: f.optional(f.number({ label: 'Estimated bandwidth', unit: 'kHz' })),
    inputImpedance: f.text({ label: 'Input impedance' }),
  },
  compute: ({ kind, r1, rf, input, rail, gbw }) => {
    const ratio = rf / r1;
    const gain = kind === 'inverting' ? -ratio : kind === 'nonInverting' ? 1 + ratio : ratio;
    const ideal = gain * input;
    const clipped = rail !== null && Math.abs(ideal) > rail;
    return {
      gain: gain || 0,
      gainDb: gain === 0 ? null : 20 * Math.log10(Math.abs(gain)),
      output: (clipped ? Math.sign(ideal) * rail! : ideal) || 0,
      clipping:
        rail === null ? null : clipped ? 'Clipped at the output limit' : 'Within the output range',
      bandwidth: gbw === null ? null : (gbw * 1000) / (1 + ratio),
      inputImpedance:
        kind === 'nonInverting'
          ? 'Very high (the op-amp input)'
          : kind === 'difference'
            ? `${r1} kΩ at V−, ${Number((r1 + rf).toPrecision(12))} kΩ at V+`
            : `${r1} kΩ`,
    };
  },
  examples: [
    {
      title: 'Non-inverting gain of 10',
      inputs: { r1: 10, rf: 90, input: 0.5, rail: 12, gbw: 1 },
      outputs: { gain: 10, gainDb: 20, output: 5, bandwidth: 100 },
    },
    {
      title: 'Inverting and clipping',
      inputs: { kind: 'inverting', r1: 2, rf: 47, input: 1, rail: 13 },
      outputs: {
        gain: -23.5,
        output: -13,
        clipping: 'Clipped at the output limit',
        inputImpedance: '2 kΩ',
      },
    },
    {
      title: 'Difference amplifier',
      inputs: { kind: 'difference', r1: 10, rf: 20, input: 0.25, gbw: 3 },
      outputs: {
        gain: 2,
        gainDb: 6.02059991,
        output: 0.5,
        bandwidth: 1000,
        inputImpedance: '10 kΩ at V−, 30 kΩ at V+',
      },
    },
  ],
});
