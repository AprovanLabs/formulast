import { defineFormula, f } from 'formulast';
import { exactly, given, si } from '../_shared/parts';

export default defineFormula({
  title: 'Ohm’s law and power',
  summary: 'Finds voltage, current, resistance, and power from any two of the four.',
  about:
    'Fill in the two values you know and leave the other two blank. Ohm’s law ties voltage, current, and resistance together, and power follows from them. It holds for resistors and other ohmic loads on DC or resistive AC. Diodes, lamps warming up, and motors change their resistance, so treat the result for those as one operating point.',
  tags: [
    "ohm's law",
    'voltage',
    'current',
    'resistance',
    'power',
    'watts',
    'amps',
    'ohms law',
    'resistor',
    'how to calculate current',
  ],
  equation: 'V = I × R\nP = V × I = I² × R = V² ÷ R',
  inputs: {
    voltage: given('Voltage', 'V', 1e-6, 1e7),
    current: given('Current', 'A', 1e-9, 1e6),
    resistance: given('Resistance', 'Ω', 1e-6, 1e12),
    power: given('Power', 'W', 1e-9, 1e10),
  },
  outputs: {
    solved: f.text({ label: 'Solved values' }),
    volts: f.number({ label: 'Voltage', unit: 'V' }),
    amps: f.number({ label: 'Current', unit: 'A' }),
    ohms: f.number({ label: 'Resistance', unit: 'Ω' }),
    watts: f.number({ label: 'Power', unit: 'W' }),
  },
  solve: { inputs: ['voltage', 'current', 'resistance', 'power'], count: 2 },
  compute: ({ voltage: v, current: i, resistance: r, power: p }) => {
    exactly(2, [v, i, r, p], 'Enter exactly two of voltage, current, resistance, and power.');
    let volts: number;
    let amps: number;
    if (v !== null && i !== null) [volts, amps] = [v, i];
    else if (v !== null && r !== null) [volts, amps] = [v, v / r];
    else if (v !== null) [volts, amps] = [v, p! / v];
    else if (i !== null && r !== null) [volts, amps] = [i * r, i];
    else if (i !== null) [volts, amps] = [p! / i, i];
    else [volts, amps] = [Math.sqrt(p! * r!), Math.sqrt(p! / r!)];
    const ohms = r ?? volts / amps;
    const watts = p ?? volts * amps;
    const solved = [
      v === null && si(volts, 'V'),
      i === null && si(amps, 'A'),
      r === null && si(ohms, 'Ω'),
      p === null && si(watts, 'W'),
    ]
      .filter(Boolean)
      .join(', ');
    return { solved, volts, amps, ohms, watts };
  },
  examples: [
    {
      title: '12 V across 240 Ω',
      inputs: { voltage: 12, resistance: 240 },
      outputs: { amps: 0.05, watts: 0.6, solved: '50 mA, 600 mW' },
    },
    {
      title: '1,500 W heater on 120 V',
      inputs: { voltage: 120, power: 1500 },
      outputs: { amps: 12.5, ohms: 9.6 },
    },
    {
      title: 'From current and resistance',
      inputs: { current: 2, resistance: 15 },
      outputs: { volts: 30, watts: 60 },
    },
    {
      title: 'From resistance and power',
      inputs: { resistance: 8, power: 50 },
      outputs: { volts: 20, amps: 2.5 },
    },
    {
      title: 'From current and power',
      inputs: { current: 0.5, power: 12 },
      outputs: { volts: 24, ohms: 48 },
    },
  ],
  refusals: [{ inputs: { voltage: 5 }, message: 'exactly two' }],
});
