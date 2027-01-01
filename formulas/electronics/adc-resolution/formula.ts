import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'ADC resolution',
  summary: 'Works out an ADC’s step size, ideal signal-to-noise ratio, and the code for a voltage.',
  about:
    'An analog-to-digital converter splits its input range into 2ⁿ steps. Each extra bit halves the step and adds about 6 dB to the ideal signal-to-noise ratio for a full-scale sine wave. Real converters fall short of that, so enter the SINAD from the datasheet to see the effective number of bits. The code shown truncates toward the step below, as many converters do.',
  tags: [
    'adc',
    'analog to digital',
    'resolution',
    'lsb',
    'enob',
    'snr',
    'quantization',
    'microcontroller',
    'sensor',
    'what resolution does my adc have',
  ],
  equation:
    'LSB = (Vref − Vmin) ÷ 2ⁿ\nSNR = 6.02n + 1.76 dB\nENOB = (SINAD − 1.76) ÷ 6.02\ncode = floor((V − Vmin) ÷ LSB)',
  sources: [
    {
      title:
        'Analog Devices MT-001, Taking the Mystery out of the Infamous Formula, “SNR = 6.02N + 1.76dB”',
    },
  ],
  inputs: {
    bits: f.integer({ label: 'Resolution', unit: 'bits', min: 1, max: 32 }),
    reference: f.number({
      label: 'Reference (full-scale) voltage',
      unit: 'V',
      min: -100,
      max: 1000,
      step: 0.1,
    }),
    input: f.optional(
      f.number({ label: 'Input voltage', unit: 'V', min: -1000, max: 1000, step: 0.1 }),
    ),
    floor: f.number({
      label: 'Lower end of range',
      unit: 'V',
      min: -1000,
      max: 100,
      default: 0,
      advanced: true,
    }),
    sinad: f.optional(
      f.number({ label: 'Datasheet SINAD', unit: 'dB', min: 2, max: 200, advanced: true }),
    ),
  },
  outputs: {
    lsb: f.number({ label: 'Step size (1 LSB)', unit: 'mV' }),
    levels: f.integer({ label: 'Number of levels' }),
    snr: f.number({ label: 'Ideal SNR', unit: 'dB', decimals: 2 }),
    code: f.optional(f.integer({ grouping: false, label: 'Output code' })),
    hex: f.optional(f.text({ label: 'Output code in hex' })),
    enob: f.optional(f.number({ label: 'Effective number of bits', unit: 'bits', decimals: 2 })),
  },
  compute: ({ bits, reference, input, floor, sinad }) => {
    const span = reference - floor;
    check(span > 1e-9, 'The reference must be above the lower end of the range.', 'reference');
    const levels = 2 ** bits;
    const step = span / levels;
    const code =
      input === null
        ? null
        : Math.min(levels - 1, Math.max(0, Math.floor((input - floor) / step + 1e-9)));
    return {
      lsb: step * 1000,
      levels,
      snr: 6.02 * bits + 1.76,
      code,
      hex:
        code === null
          ? null
          : `0x${code
              .toString(16)
              .toUpperCase()
              .padStart(Math.ceil(bits / 4), '0')}`,
      enob: sinad === null ? null : (sinad - 1.76) / 6.02,
    };
  },
  examples: [
    {
      title: '12-bit ADC at 3.3 V',
      inputs: { bits: 12, reference: 3.3, input: 1.65 },
      outputs: { lsb: 0.805664062, levels: 4096, snr: 74, code: 2048, hex: '0x800' },
    },
    {
      title: '16-bit converter',
      inputs: { bits: 16, reference: 5, sinad: 92 },
      outputs: { snr: 98.09, enob: 14.99 },
      tolerance: 0.02,
    },
    {
      title: '10-bit at full scale',
      inputs: { bits: 10, reference: 5, input: 5 },
      outputs: { code: 1023, hex: '0x3FF', lsb: 4.8828125 },
    },
  ],
  refusals: [{ inputs: { bits: 8, reference: 0 }, message: 'above' }],
});
