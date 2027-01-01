import { check, defineFormula, f } from 'formulast';
import { given, nearestStandard } from '../_shared/parts';

export default defineFormula({
  title: 'Voltage divider',
  summary:
    'Finds the output of a two-resistor voltage divider, or the resistor for a target voltage.',
  about:
    'A voltage divider scales a voltage down with two resistors in series, taking the output across the lower one. Give both resistors to find the output, or give the upper resistor and a target voltage to find the lower one, rounded to the nearest E24 value. A load on the output pulls the voltage down, so include it when the divider drives anything other than a high-impedance input. Dividers suit signals and references better than power supplies.',
  tags: [
    'voltage divider',
    'potential divider',
    'resistor',
    'level shifting',
    'thevenin',
    'circuit',
    'e24',
    'what voltage does a divider give',
  ],
  equation:
    'Vout = Vin × R₂ ÷ (R₁ + R₂)\nR₂ = R₁ × Vout ÷ (Vin − Vout)\nwith a load, R₂ becomes R₂ ∥ Rload',
  inputs: {
    input: f.number({ label: 'Input voltage', unit: 'V', min: 0.001, max: 1e5 }),
    r1: f.number({ label: 'Upper resistor R1', unit: 'Ω', min: 0.1, max: 1e10 }),
    r2: given('Lower resistor R2', 'Ω', 0.1, 1e10, 'Leave blank to find R2 from a target voltage.'),
    target: given('Target output voltage', 'V', 0.0001, 1e5, undefined, { r2: null }),
    load: f.optional(
      f.number({
        label: 'Load resistance',
        unit: 'Ω',
        min: 0.1,
        max: 1e12,
        advanced: true,
        help: 'Resistance of whatever the output drives.',
      }),
    ),
  },
  outputs: {
    output: f.number({ label: 'Output voltage', unit: 'V' }),
    lower: f.number({ label: 'R2 used', unit: 'Ω' }),
    exactLower: f.optional(f.number({ label: 'Exact R2 for target', unit: 'Ω' })),
    ratio: f.number({ label: 'Output ÷ input' }),
    current: f.number({ label: 'Current drawn', unit: 'mA' }),
    power: f.number({ label: 'Power in R1 and R2', unit: 'mW' }),
    impedance: f.number({
      label: 'Output impedance',
      unit: 'Ω',
      help: 'Thévenin resistance seen by the load.',
    }),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  headline: 'solved',
  compute: ({ input, r1, r2, target, load }) => {
    let lower = r2;
    let exactLower: number | null = null;
    if (lower === null) {
      check(target !== null, 'Enter R2, or a target voltage to find it.', 'r2');
      check(target < input, 'The target must be below the input voltage.', 'target');
      const needed = (r1 * target) / (input - target);
      if (load !== null) {
        check(load > needed, 'The load alone pulls the output below the target. Lower R1.', 'load');
        exactLower = 1 / (1 / needed - 1 / load);
      } else exactLower = needed;
      lower = nearestStandard('e24', exactLower);
    }
    const bottom = load === null ? lower : 1 / (1 / lower + 1 / load);
    const amps = input / (r1 + bottom);
    const output = amps * bottom;
    return {
      solved: r2 === null ? 'lower' : 'output',
      output,
      lower,
      exactLower,
      ratio: bottom / (r1 + bottom),
      current: amps * 1000,
      power: (amps * amps * r1 + (output * output) / lower) * 1000,
      impedance: (r1 * lower) / (r1 + lower),
    };
  },
  examples: [
    {
      title: '5 V logic to 3.3 V',
      inputs: { input: 5, r1: 1000, r2: 2000 },
      outputs: { output: 3.33333333, current: 1.66666667, impedance: 666.666667 },
    },
    {
      title: 'Find R2 for 2.5 V from 12 V',
      inputs: { input: 12, r1: 10000, target: 2.5 },
      outputs: { exactLower: 2631.57895, lower: 2700, output: 2.5511811 },
    },
    {
      title: 'With a load',
      inputs: { input: 10, r1: 1000, r2: 1000, load: 1000 },
      outputs: { output: 3.33333333, power: 55.5555556 },
    },
  ],
  refusals: [
    { inputs: { input: 5, r1: 1000 }, message: 'target' },
    { inputs: { input: 5, r1: 1000, target: 6 }, message: 'below' },
  ],
});
