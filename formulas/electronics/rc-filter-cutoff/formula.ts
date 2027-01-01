import { check, defineFormula, f, steps } from 'formulast';
import { given } from '../_shared/parts';

export default defineFormula({
  title: 'RC filter cutoff',
  summary: 'Finds the cutoff of a first-order RC filter and its gain and phase at any frequency.',
  about:
    'A single resistor and capacitor form a gentle filter. At the cutoff frequency the output is 3 dB down, about 71% of the input voltage, and beyond it the response falls 20 dB per decade. The result assumes a low-impedance source and a high-impedance load. Leave the capacitor blank and give a target cutoff to size the capacitor instead.',
  tags: [
    'rc filter',
    'low pass',
    'high pass',
    'cutoff frequency',
    'corner frequency',
    'bode',
    'capacitor',
    'filter',
    'what is the cutoff frequency',
  ],
  equation:
    'fc = 1 ÷ (2πRC)\nlow-pass gain = 1 ÷ √(1 + (f/fc)²)\nhigh-pass gain = (f/fc) ÷ √(1 + (f/fc)²)\ngain in dB = 20 log₁₀(gain)',
  inputs: {
    kind: f.choice({
      label: 'Filter type',
      default: 'low',
      options: { low: 'Low-pass', high: 'High-pass' },
    }),
    resistance: f.number({ label: 'Resistance', unit: 'kΩ', min: 0.0001, max: 1e6 }),
    capacitance: given(
      'Capacitance',
      'nF',
      0.0001,
      1e9,
      'Leave blank to size it for a target cutoff.',
    ),
    target: given('Target cutoff', 'Hz', 0.001, 1e10, undefined, { capacitance: null }),
    signal: f.number({
      label: 'Frequency to check',
      unit: 'Hz',
      min: 0.001,
      max: 1e11,
      default: 10000,
    }),
  },
  outputs: {
    cutoff: f.number({ label: 'Cutoff frequency (−3 dB)', unit: 'Hz' }),
    capacitor: f.number({ label: 'Capacitance used', unit: 'nF' }),
    gainDb: f.number({ label: 'Gain at checked frequency', unit: 'dB', decimals: 2 }),
    passed: f.percent({ label: 'Voltage passed', decimals: 1 }),
    phase: f.number({ label: 'Phase shift', unit: '°', decimals: 1 }),
    response: f.table({
      label: 'Frequency response',
      columns: {
        decade: f.number({ label: 'log₁₀ frequency (3 = 1 kHz)', decimals: 2 }),
        hz: f.number({ label: 'Frequency', unit: 'Hz' }),
        db: f.number({ label: 'Gain', unit: 'dB', decimals: 2 }),
      },
    }),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  chart: {
    type: 'line',
    table: 'response',
    x: 'decade',
    y: ['db'],
    title: 'Gain across frequency',
  },
  headline: 'solved',
  compute: ({ kind, resistance, capacitance, target, signal }) => {
    const r = resistance * 1000;
    let c: number;
    if (capacitance !== null) c = capacitance * 1e-9;
    else {
      check(target !== null, 'Enter a capacitance, or a target cutoff to find one.', 'capacitance');
      c = 1 / (2 * Math.PI * r * target);
    }
    const cutoff = 1 / (2 * Math.PI * r * c);
    const gain = (hz: number) => {
      const x = hz / cutoff;
      return (kind === 'low' ? 1 : x) / Math.hypot(1, x);
    };
    const db = (hz: number) => 20 * Math.log10(gain(hz));
    const lag = (Math.atan(signal / cutoff) * 180) / Math.PI;
    const mid = Math.log10(cutoff);
    return {
      solved: capacitance === null ? 'capacitor' : 'cutoff',
      cutoff,
      capacitor: c * 1e9,
      gainDb: db(signal),
      passed: gain(signal) * 100,
      phase: kind === 'low' ? -lag : 90 - lag,
      response: steps(mid - 2, mid + 2, 41).map((decade) => {
        const hz = 10 ** decade;
        return { decade, hz, db: db(hz) };
      }),
    };
  },
  examples: [
    {
      title: '1 kΩ and 100 nF low-pass',
      inputs: { resistance: 1, capacitance: 100, signal: 10000 },
      outputs: {
        cutoff: 1591.54943,
        gainDb: -16.0722353,
        phase: -80.9569389,
      },
    },
    {
      title: 'High-pass one decade below cutoff',
      inputs: { kind: 'high', resistance: 10, target: 100, signal: 10 },
      outputs: { cutoff: 100, capacitor: 159.154943, gainDb: -20.0432137, phase: 84.2894069 },
    },
  ],
  refusals: [{ inputs: { resistance: 1 }, message: 'target cutoff' }],
});
