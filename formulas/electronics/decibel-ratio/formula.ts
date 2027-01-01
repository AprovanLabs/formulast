import { check, defineFormula, f } from 'formulast';
import { exactly } from '../_shared/parts';

export default defineFormula({
  title: 'Decibel ratio',
  summary: 'Converts a gain or loss between decibels, a plain ratio, and two measured levels.',
  about:
    'Decibels express a ratio on a log scale. Power ratios use 10 × log₁₀, and voltage or current ratios across the same impedance use 20 × log₁₀, so doubling power is +3 dB and doubling voltage is +6 dB. Give the decibels, the ratio, or both measured levels.',
  tags: [
    'decibel',
    'db',
    'gain',
    'attenuation',
    'loss',
    'ratio',
    'amplifier',
    'rf',
    'signal',
    'how to convert db to a ratio',
  ],
  equation: 'power: dB = 10 log₁₀(P₂/P₁)\nvoltage or current: dB = 20 log₁₀(V₂/V₁)',
  inputs: {
    kind: f.choice({
      label: 'Quantity',
      default: 'power',
      options: { power: 'Power', voltage: 'Voltage or current' },
    }),
    db: f.optional(
      f.number({
        label: 'Decibels',
        unit: 'dB',
        min: -300,
        max: 300,
        help: 'Give decibels, a ratio, or both levels.',
      }),
    ),
    ratio: f.optional(f.number({ label: 'Ratio (output ÷ input)', min: 1e-15, max: 1e15 })),
    inputLevel: f.optional(
      f.number({
        label: 'Input level',
        min: 1e-15,
        max: 1e15,
        help: 'Any unit, the same for both levels.',
      }),
    ),
    outputLevel: f.optional(f.number({ label: 'Output level', min: 1e-15, max: 1e15 })),
  },
  outputs: {
    decibels: f.number({ label: 'Gain', unit: 'dB', decimals: 3 }),
    factor: f.number({ label: 'Ratio' }),
    change: f.percent({ label: 'Output as share of input' }),
    nepers: f.number({ label: 'In nepers', unit: 'Np', decimals: 4 }),
    meaning: f.text({ label: 'Meaning' }),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  headline: 'solved',
  compute: ({ kind, db, ratio, inputLevel, outputLevel }) => {
    check(
      (inputLevel === null) === (outputLevel === null),
      'Enter both the input and output levels.',
      inputLevel === null ? 'inputLevel' : 'outputLevel',
    );
    const measured = inputLevel !== null && outputLevel !== null ? outputLevel / inputLevel : null;
    exactly(1, [db, ratio, measured], 'Enter just one of decibels, a ratio, or a pair of levels.');
    const k = kind === 'power' ? 10 : 20;
    const factor = db !== null ? 10 ** (db / k) : (ratio ?? measured!);
    const decibels = db ?? k * Math.log10(factor);
    return {
      solved: db === null ? 'decibels' : 'factor',
      decibels,
      factor,
      change: factor * 100,
      nepers: (decibels / 20) * Math.LN10,
      meaning: Math.abs(decibels) < 1e-9 ? 'No change' : decibels > 0 ? 'Gain' : 'Loss',
    };
  },
  examples: [
    {
      title: 'Doubling power',
      inputs: { inputLevel: 5, outputLevel: 10 },
      outputs: { decibels: 3.0103, factor: 2 },
      tolerance: 0.0001,
    },
    {
      title: '−20 dB of voltage',
      inputs: { kind: 'voltage', db: -20 },
      outputs: { factor: 0.1, change: 10, meaning: 'Loss' },
    },
    {
      title: 'Voltage gain of 100',
      inputs: { kind: 'voltage', ratio: 100 },
      outputs: { decibels: 40, nepers: 4.60517019 },
    },
  ],
  refusals: [{ inputs: { inputLevel: 1 }, message: 'both' }],
});
