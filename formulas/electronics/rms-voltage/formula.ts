import { defineFormula, f } from 'formulast';
import { oneOf } from '../_shared/circuits';

const S2 = Math.SQRT2;
const PI = Math.PI;

// Ratios to the peak value: [rms, average of |v|, bipolar].
const WAVES = {
  sine: [1 / S2, 2 / PI, true],
  square: [1, 1, true],
  triangle: [1 / Math.sqrt(3), 0.5, true],
  fullWave: [1 / S2, 2 / PI, false],
  halfWave: [0.5, 1 / PI, false],
} as const;

const known = (label: string, help?: string) =>
  f.optional(f.number({ label, unit: 'V', min: 1e-9, max: 1e9, help }));

export default defineFormula({
  title: 'RMS voltage',
  summary: 'Converts among RMS, peak, peak-to-peak, and average voltage for common waveforms.',
  about:
    'RMS voltage is the steady DC voltage that would heat a resistor equally, and it is what mains ratings quote. Enter any one measure. Sine, square, and triangle waves are taken as centered on zero, so their average is the rectified average. Rectified sine waves and pulse trains sit between zero and the peak, so peak and peak-to-peak are the same. Inexpensive meters measure the average and scale it for a sine wave; the last result shows what one would read. The same ratios apply to current.',
  tags: [
    'rms',
    'peak voltage',
    'peak to peak',
    'vpp to vrms',
    'root mean square',
    'crest factor',
    'pwm average voltage',
    'ac voltage',
    'what is the peak of 120v',
  ],
  equation:
    'sine: Vrms = Vp ÷ √2; Vavg = 2 Vp ÷ π\nsquare: Vrms = Vavg = Vp\ntriangle or sawtooth: Vrms = Vp ÷ √3; Vavg = Vp ÷ 2\nhalf-wave rectified: Vrms = Vp ÷ 2; Vavg = Vp ÷ π\npulse: Vrms = Vp √D; Vavg = Vp × D\ncrest factor = Vp ÷ Vrms; form factor = Vrms ÷ Vavg',
  inputs: {
    wave: f.choice({
      label: 'Waveform',
      default: 'sine',
      options: {
        sine: 'Sine',
        square: 'Square',
        triangle: 'Triangle or sawtooth',
        fullWave: 'Full-wave rectified sine',
        halfWave: 'Half-wave rectified sine',
        pulse: 'Pulse train (PWM)',
      },
    }),
    rms: known('RMS voltage'),
    peak: known('Peak voltage'),
    peakToPeak: known('Peak-to-peak voltage'),
    average: known('Average voltage', 'Rectified average for waves centered on zero.'),
    duty: f.percent({
      label: 'Duty cycle',
      min: 0.1,
      max: 100,
      default: 50,
      when: { wave: 'pulse' },
    }),
    load: f.optional(
      f.number({
        label: 'Load resistance',
        unit: 'Ω',
        min: 0.001,
        max: 1e10,
        help: 'Optional. Shows the power delivered.',
      }),
    ),
  },
  outputs: {
    rmsOut: f.number({ label: 'RMS voltage', unit: 'V' }),
    peakOut: f.number({ label: 'Peak voltage', unit: 'V' }),
    ppOut: f.number({ label: 'Peak-to-peak voltage', unit: 'V' }),
    avgOut: f.number({
      label: 'Rectified average',
      unit: 'V',
      follows: {
        wave: {
          fullWave: { label: 'Average (DC)' },
          halfWave: { label: 'Average (DC)' },
          pulse: { label: 'Average (DC)' },
        },
      },
    }),
    crest: f.number({ label: 'Crest factor', decimals: 3 }),
    form: f.number({ label: 'Form factor', decimals: 3 }),
    power: f.optional(f.number({ label: 'Power in the load', unit: 'W' })),
    meter: f.optional(
      f.number({
        label: 'Average-responding meter reading',
        unit: 'V',
        help: 'For waves centered on zero.',
      }),
    ),
    solved: f.text({ label: 'Solved for', help: 'The output key of the leading value.' }),
  },
  solve: { inputs: ['rms', 'peak', 'peakToPeak', 'average'], count: 1 },
  headline: 'solved',
  compute: ({ wave, rms, peak, peakToPeak, average, duty, load }) => {
    oneOf(
      [rms, peak, peakToPeak, average],
      'Enter exactly one of RMS, peak, peak-to-peak, or average voltage.',
    );
    const d = duty / 100;
    const [kr, ka, bipolar] = wave === 'pulse' ? [Math.sqrt(d), d, false] : WAVES[wave];
    const kp = bipolar ? 2 : 1;
    const p =
      rms !== null
        ? rms / kr
        : peak !== null
          ? peak
          : peakToPeak !== null
            ? peakToPeak / kp
            : average! / ka;
    const r = p * kr;
    return {
      rmsOut: r,
      peakOut: p,
      ppOut: p * kp,
      avgOut: p * ka,
      crest: 1 / kr,
      form: kr / ka,
      power: load === null ? null : (r * r) / load,
      meter: bipolar ? (p * ka * PI) / (2 * S2) : null,
      solved: rms !== null ? 'peakOut' : 'rmsOut',
    };
  },
  examples: [
    {
      title: '120 V mains',
      inputs: { rms: 120 },
      outputs: { peakOut: 169.705627, ppOut: 339.411255, avgOut: 108.037958, form: 1.11072073 },
    },
    {
      title: 'Triangle wave on a scope',
      inputs: { wave: 'triangle', peakToPeak: 20 },
      outputs: { rmsOut: 5.77350269, avgOut: 5 },
    },
    {
      title: '12 V PWM at 25%',
      inputs: { wave: 'pulse', peak: 12, duty: 25, load: 10 },
      outputs: { rmsOut: 6, avgOut: 3, ppOut: 12, power: 3.6, meter: null },
    },
    {
      title: 'Half-wave rectified',
      inputs: { wave: 'halfWave', peak: 17 },
      outputs: { rmsOut: 8.5, avgOut: 5.41126807 },
    },
    {
      title: 'Square wave from its average',
      inputs: { wave: 'square', average: 5 },
      outputs: { rmsOut: 5, ppOut: 10 },
    },
  ],
  refusals: [{ inputs: { rms: 1, peak: 2 }, message: 'exactly one' }],
});
