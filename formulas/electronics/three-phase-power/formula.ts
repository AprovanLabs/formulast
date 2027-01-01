import { defineFormula, f } from 'formulast';
import { exactly, given, MAINS_CAUTION } from '../_shared/parts';

export default defineFormula({
  title: 'Three-phase power',
  summary:
    'Converts between current and real, apparent, and reactive power on a three-phase supply.',
  about:
    'Give the line-to-line voltage and either the line current or the real power. Real power does the work, apparent power is what cables and transformers must carry, and the power factor links them. The load is taken as balanced across all three phases. For a motor, use its electrical input power, which is shaft power divided by efficiency.',
  tags: [
    'three phase',
    '3 phase',
    'kva',
    'kw to amps',
    'amps to kw',
    'power factor',
    'apparent power',
    'electrical',
    'how many amps on three phase',
  ],
  equation: 'S = √3 × V × I\nP = S × PF\nQ = √(S² − P²)',
  caution: MAINS_CAUTION,
  inputs: {
    voltage: f.number({ label: 'Line-to-line voltage', unit: 'V', min: 1, max: 1e6 }),
    current: given('Line current', 'A', 0.001, 1e6),
    power: given('Real power', 'kW', 0.001, 1e7),
    powerFactor: f.number({ label: 'Power factor', min: 0.05, max: 1, step: 0.05, default: 0.85 }),
  },
  outputs: {
    kw: f.number({ label: 'Real power', unit: 'kW', decimals: 2 }),
    amps: f.number({ label: 'Line current', unit: 'A', decimals: 2 }),
    kva: f.number({ label: 'Apparent power', unit: 'kVA', decimals: 2 }),
    kvar: f.number({ label: 'Reactive power', unit: 'kvar', decimals: 2 }),
    phaseVoltage: f.number({ label: 'Line-to-neutral voltage', unit: 'V', decimals: 1 }),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  solve: { inputs: ['current', 'power'], count: 1 },
  headline: 'solved',
  compute: ({ voltage, current, power, powerFactor: pf }) => {
    exactly(1, [current, power], 'Enter either the line current or the real power.');
    const perAmp = (Math.sqrt(3) * voltage) / 1000;
    const kva = current !== null ? perAmp * current : power! / pf;
    return {
      solved: current === null ? 'amps' : 'kw',
      kw: power ?? kva * pf,
      amps: current ?? kva / perAmp,
      kva,
      kvar: kva * Math.sqrt(Math.max(0, 1 - pf * pf)),
      phaseVoltage: voltage / Math.sqrt(3),
    };
  },
  examples: [
    {
      title: '32 A at 400 V',
      inputs: { voltage: 400, current: 32, powerFactor: 0.85 },
      outputs: { kva: 22.1702503, kw: 18.8447128, kvar: 11.6789041, phaseVoltage: 230.940108 },
    },
    {
      title: 'Current for 50 kW at 480 V',
      inputs: { voltage: 480, power: 50, powerFactor: 0.9 },
      outputs: { solved: 'amps', amps: 66.8229478 },
    },
    {
      title: 'Resistive heater',
      inputs: { voltage: 208, current: 20, powerFactor: 1 },
      outputs: { kvar: 0, kw: 7.20533136 },
    },
  ],
  refusals: [{ inputs: { voltage: 400 }, message: 'either' }],
});
