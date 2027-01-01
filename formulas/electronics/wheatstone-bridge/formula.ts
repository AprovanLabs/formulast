import { check, defineFormula, f } from 'formulast';
import { given } from '../_shared/parts';

export default defineFormula({
  title: 'Wheatstone bridge',
  summary: 'Finds the output of a Wheatstone bridge, or the unknown resistance behind a reading.',
  about:
    'A Wheatstone bridge compares two voltage dividers. R1 sits above R2 on the left, R3 above Rx on the right, and the output is the right midpoint minus the left. It reads zero when R1/R2 equals R3/Rx. Strain gauges, load cells, and resistance thermometers use this to turn tiny resistance changes into a measurable voltage. The output assumes a high-impedance meter.',
  tags: [
    'wheatstone bridge',
    'bridge circuit',
    'strain gauge',
    'load cell',
    'rtd',
    'sensor',
    'resistor',
    'voltage divider',
    'how to find unknown resistance',
  ],
  equation: 'Vout = Vs × (Rx/(R3 + Rx) − R2/(R1 + R2))\nbalanced when Rx = R3 × R2 ÷ R1',
  inputs: {
    supply: f.number({ label: 'Excitation voltage', unit: 'V', min: 0.001, max: 1000 }),
    r1: f.number({ label: 'R1 (left top)', unit: 'Ω', min: 0.1, max: 1e9 }),
    r2: f.number({ label: 'R2 (left bottom)', unit: 'Ω', min: 0.1, max: 1e9 }),
    r3: f.number({ label: 'R3 (right top)', unit: 'Ω', min: 0.1, max: 1e9 }),
    rx: given('Rx (right bottom)', 'Ω', 0.1, 1e9, 'Leave blank to find Rx from a measured output.'),
    measured: f.optional(
      f.number({
        label: 'Measured output',
        unit: 'mV',
        min: -1e6,
        max: 1e6,
        when: { rx: null },
      }),
    ),
  },
  outputs: {
    output: f.number({ label: 'Bridge output', unit: 'mV' }),
    unknown: f.number({ label: 'Rx', unit: 'Ω' }),
    balance: f.number({ label: 'Rx that balances the bridge', unit: 'Ω' }),
    sensitivity: f.number({ label: 'Output per volt of excitation', unit: 'mV/V' }),
    current: f.number({ label: 'Supply current', unit: 'mA' }),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  headline: 'solved',
  compute: ({ supply, r1, r2, r3, rx, measured }) => {
    const left = r2 / (r1 + r2);
    let unknown = rx;
    if (unknown === null) {
      check(measured !== null, 'Enter Rx, or a measured output to find it.', 'rx');
      const right = left + measured / 1000 / supply;
      check(
        right > 1e-9 && right < 1 - 1e-9,
        'This bridge can’t produce that output. Check the reading and its sign.',
        'measured',
      );
      unknown = (r3 * right) / (1 - right);
    }
    const ratio = unknown / (r3 + unknown) - left;
    return {
      solved: rx === null ? 'unknown' : 'output',
      output: ratio * supply * 1000,
      unknown,
      balance: (r3 * r2) / r1,
      sensitivity: ratio * 1000,
      current: (supply / (r1 + r2) + supply / (r3 + unknown)) * 1000,
    };
  },
  examples: [
    {
      title: 'Quarter-bridge strain gauge',
      inputs: { supply: 10, r1: 350, r2: 350, r3: 350, rx: 350.7 },
      outputs: { output: 4.995005, balance: 350 },
    },
    {
      title: 'Unknown resistor at balance',
      inputs: { supply: 5, r1: 100, r2: 200, r3: 150, measured: 0 },
      outputs: { unknown: 300, current: 27.7777778 },
    },
    {
      title: 'Unknown resistor from a reading',
      inputs: { supply: 12, r1: 1000, r2: 1000, r3: 1000, measured: 2000 },
      outputs: { unknown: 2000 },
    },
  ],
  refusals: [
    { inputs: { supply: 5, r1: 100, r2: 100, r3: 100, measured: 3000 }, message: 'can’t produce' },
  ],
});
