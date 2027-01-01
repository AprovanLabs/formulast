import { check, defineFormula, f } from 'formulast';
import { MAINS_CAUTION } from '../_shared/parts';

export default defineFormula({
  title: 'Power factor correction',
  summary: 'Sizes the capacitor bank that raises a load’s power factor to a target.',
  about:
    'Motors and transformers draw reactive power that loads the supply without doing work. Capacitors in parallel supply it locally, which cuts line current and frees capacity. The result gives the bank rating in kvar and the capacitance per phase. It assumes sinusoidal current; harmonics need detuned reactors, and correcting all the way to 1 risks overcorrection at light load.',
  tags: [
    'power factor',
    'power factor correction',
    'kvar',
    'capacitor bank',
    'reactive power',
    'three phase',
    'electrical',
    'how much capacitance do i need',
  ],
  equation:
    'Qc = P × (tan(acos PF₁) − tan(acos PF₂))\nC = Qc ÷ (2πf × V²)\nthree phase, per phase: delta C = Qc ÷ (3 × 2πf × V²), star C = 3 × that',
  caution: MAINS_CAUTION,
  inputs: {
    power: f.number({ label: 'Real power', unit: 'kW', min: 0.01, max: 1e6 }),
    from: f.number({ label: 'Present power factor', min: 0.1, max: 0.99, step: 0.01 }),
    to: f.number({ label: 'Target power factor', min: 0.2, max: 1, step: 0.01, default: 0.95 }),
    connection: f.choice({
      label: 'Connection',
      default: 'delta',
      options: { delta: 'Three phase, delta', star: 'Three phase, star', single: 'Single phase' },
    }),
    voltage: f.number({
      label: 'Line-to-line voltage',
      follows: { connection: { single: { label: 'Supply voltage' } } },
      unit: 'V',
      min: 10,
      max: 1e5,
      default: 400,
    }),
    frequency: f.number({ label: 'Frequency', unit: 'Hz', min: 10, max: 1000, default: 50 }),
  },
  outputs: {
    kvar: f.number({ label: 'Capacitor bank rating', unit: 'kvar', decimals: 2 }),
    capacitance: f.number({
      follows: { connection: { single: { label: 'Capacitance' } } },
      label: 'Capacitance per phase',
      unit: 'µF',
      decimals: 1,
    }),
    before: f.number({ label: 'Line current before', unit: 'A', decimals: 1 }),
    after: f.number({ label: 'Line current after', unit: 'A', decimals: 1 }),
    reduction: f.percent({ label: 'Current reduction', decimals: 1 }),
    freed: f.number({ label: 'Capacity freed', unit: 'kVA', decimals: 2 }),
  },
  compute: ({ power, from, to, voltage, frequency, connection }) => {
    check(to > from, 'The target must be higher than the present power factor.', 'to');
    const kvar = power * (Math.tan(Math.acos(from)) - Math.tan(Math.acos(to)));
    const w = 2 * Math.PI * frequency;
    const divisor = connection === 'delta' ? 3 : 1;
    const k = connection === 'single' ? 1 : Math.sqrt(3);
    const amps = (pf: number) => (power * 1000) / (k * voltage * pf);
    return {
      kvar,
      capacitance: ((kvar * 1000) / (divisor * w * voltage * voltage)) * 1e6,
      before: amps(from),
      after: amps(to),
      reduction: (1 - from / to) * 100,
      freed: power / from - power / to,
    };
  },
  examples: [
    {
      title: '100 kW from 0.75 to 0.95',
      inputs: { power: 100, from: 0.75, to: 0.95 },
      outputs: {
        kvar: 55.3232999,
        capacitance: 366.874027,
        reduction: 21.0526316,
      },
    },
    {
      title: 'Single phase, 0.8 to 1',
      inputs: { power: 4, from: 0.8, to: 1, voltage: 240, frequency: 60, connection: 'single' },
      outputs: { kvar: 3, freed: 1, reduction: 20, capacitance: 138.155333 },
    },
    {
      title: 'Star connection',
      inputs: { power: 4, from: 0.6, to: 0.8, voltage: 400, connection: 'star' },
      outputs: { kvar: 2.33333333, capacitance: 46.4201917 },
    },
  ],
  refusals: [{ inputs: { power: 10, from: 0.95, to: 0.9 }, message: 'higher' }],
});
