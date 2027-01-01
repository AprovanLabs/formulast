import { defineFormula, f } from 'formulast';
import { exactly, given } from '../_shared/parts';

export default defineFormula({
  title: 'LC resonance',
  summary:
    'Finds the resonant frequency of an inductor and capacitor, or the part needed to hit one.',
  about:
    'An inductor and a capacitor trade energy at one natural frequency, where their reactances cancel. Give any two of inductance, capacitance, and frequency. Add the circuit’s series resistance to get the quality factor and bandwidth of a series RLC circuit. Stray capacitance and the coil’s own self-resonance shift real results, especially at radio frequencies.',
  tags: [
    'lc circuit',
    'resonance',
    'tank circuit',
    'inductor',
    'capacitor',
    'rlc',
    'q factor',
    'reactance',
    'filter',
    'what is the resonant frequency',
  ],
  equation: 'f₀ = 1 ÷ (2π√(LC))\nX = √(L/C)\nQ = X ÷ R (series RLC)\nbandwidth = f₀ ÷ Q',
  inputs: {
    inductance: given('Inductance', 'µH', 0.001, 1e9),
    capacitance: given('Capacitance', 'nF', 0.0001, 1e9),
    frequency: given('Frequency', 'kHz', 0.0001, 1e8),
    resistance: f.optional(
      f.number({
        label: 'Series resistance',
        unit: 'Ω',
        min: 0.001,
        max: 1e9,
        help: 'Optional. Adds Q and bandwidth.',
      }),
    ),
  },
  outputs: {
    resonance: f.number({ label: 'Resonant frequency', unit: 'kHz' }),
    inductor: f.number({ label: 'Inductance', unit: 'µH' }),
    capacitor: f.number({ label: 'Capacitance', unit: 'nF' }),
    reactance: f.number({ label: 'Reactance at resonance', unit: 'Ω' }),
    q: f.optional(f.number({ label: 'Quality factor Q' })),
    bandwidth: f.optional(f.number({ label: 'Bandwidth', unit: 'kHz' })),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  solve: { inputs: ['inductance', 'capacitance', 'frequency'], count: 2 },
  headline: 'solved',
  compute: ({ inductance, capacitance, frequency, resistance }) => {
    exactly(
      2,
      [inductance, capacitance, frequency],
      'Enter exactly two of inductance, capacitance, and frequency.',
    );
    const w = frequency === null ? 0 : 2 * Math.PI * frequency * 1000;
    const l = inductance === null ? 1 / (w * w * capacitance! * 1e-9) : inductance * 1e-6;
    const c = capacitance === null ? 1 / (w * w * l) : capacitance * 1e-9;
    const hz = frequency === null ? 1 / (2 * Math.PI * Math.sqrt(l * c)) : frequency * 1000;
    const reactance = Math.sqrt(l / c);
    const q = resistance === null ? null : reactance / resistance;
    return {
      solved: inductance === null ? 'inductor' : capacitance === null ? 'capacitor' : 'resonance',
      resonance: hz / 1000,
      inductor: l * 1e6,
      capacitor: c * 1e9,
      reactance,
      q,
      bandwidth: q === null ? null : hz / 1000 / q,
    };
  },
  examples: [
    {
      title: '100 µH with 10 nF',
      inputs: { inductance: 100, capacitance: 10, resistance: 5 },
      outputs: { resonance: 159.154943, reactance: 100, q: 20, bandwidth: 7.95774715 },
    },
    {
      title: 'Capacitor for 1 MHz',
      inputs: { inductance: 250, frequency: 1000 },
      outputs: { solved: 'capacitor', capacitor: 0.101321184 },
    },
    {
      title: 'Inductor for 455 kHz',
      inputs: { capacitance: 0.47, frequency: 455 },
      outputs: { inductor: 260.327239, q: null },
    },
  ],
  refusals: [{ inputs: { inductance: 1, capacitance: 1, frequency: 1 }, message: 'exactly two' }],
});
