import { check, defineFormula, f } from 'formulast';
import { nearestE, oneOf } from '../_shared/circuits';

export default defineFormula({
  title: 'Adjustable regulator',
  summary:
    'Finds the resistor for a target voltage on an LM317-style regulator, or the voltage a pair gives.',
  about:
    'An adjustable linear regulator holds a fixed reference between its output and adjust pins. R1 sits across those pins and R2 runs from adjust to ground. Give a target voltage or an R2. Defaults match the LM317, which covers 1.25 to 37 V and up to 1.5 A; change them for other parts. The LM317 needs up to 10 mA of load to stay in regulation, so an R1 of 120 Ω is the safe choice when the load can drop to nothing. Add the input voltage and load to see the heat the regulator must shed.',
  tags: [
    'lm317',
    'adjustable regulator',
    'voltage regulator',
    'linear regulator',
    'lm338',
    'lm1117',
    'power supply',
    'resistor',
    'what resistors for lm317',
  ],
  equation:
    'Vout = Vref × (1 + R2/R1) + Iadj × R2\nR2 = (Vout − Vref) ÷ (Vref/R1 + Iadj)\nheat = (Vin − Vout) × Iload + Vin × Idivider',
  sources: [
    {
      title: 'Texas Instruments, LM317 3-pin adjustable regulator datasheet (SLVS044)',
      url: 'https://www.ti.com/lit/ds/symlink/lm317.pdf',
    },
  ],
  inputs: {
    target: f.optional(f.number({ label: 'Target output voltage', unit: 'V', min: 0.2, max: 500 })),
    r2: f.optional(f.number({ label: 'R2 (adjust to ground)', unit: 'Ω', min: 0, max: 1e7 })),
    r1: f.number({
      label: 'R1 (output to adjust)',
      unit: 'Ω',
      min: 10,
      max: 1e6,
      default: 240,
    }),
    series: f.choice({
      label: 'Standard resistors',
      default: 'e96',
      options: { e96: 'E96 (1%)', e24: 'E24 (5%)', e12: 'E12 (10%)' },
    }),
    vin: f.optional(
      f.number({ label: 'Input voltage', unit: 'V', min: 0.5, max: 600, help: 'Optional.' }),
    ),
    load: f.optional(
      f.number({ label: 'Load current', unit: 'A', min: 0, max: 100, help: 'Optional.' }),
    ),
    vref: f.number({
      label: 'Reference voltage',
      unit: 'V',
      min: 0.1,
      max: 20,
      default: 1.25,
      advanced: true,
    }),
    iadj: f.number({
      label: 'Adjust pin current',
      unit: 'µA',
      min: 0,
      max: 1000,
      default: 50,
      advanced: true,
    }),
    headroom: f.number({
      label: 'Headroom needed',
      unit: 'V',
      min: 0,
      max: 20,
      default: 3,
      advanced: true,
      help: 'How far the input must sit above the output.',
    }),
  },
  outputs: {
    exact: f.number({ label: 'R2 needed', unit: 'Ω' }),
    output: f.number({ label: 'Output voltage', unit: 'V', decimals: 3 }),
    standard: f.optional(f.number({ label: 'Nearest standard R2', unit: 'Ω' })),
    error: f.optional(f.percent({ label: 'Error with the standard R2', decimals: 2 })),
    divider: f.number({ label: 'Current through R2', unit: 'mA' }),
    minInput: f.number({ label: 'Minimum input voltage', unit: 'V', decimals: 2 }),
    heat: f.optional(f.number({ label: 'Heat in the regulator', unit: 'W' })),
    efficiency: f.optional(f.percent({ label: 'Efficiency', decimals: 1 })),
    note: f.optional(f.text({ label: 'Note' })),
    solved: f.text({ label: 'Solved for', help: 'The output key of the solved value.' }),
  },
  solve: { inputs: ['target', 'r2'], count: 1 },
  headline: 'solved',
  compute: (x) => {
    oneOf([x.target, x.r2], 'Enter either a target voltage or an R2.');
    const g = x.vref / x.r1 + x.iadj * 1e-6;
    let exact: number;
    let standard: number | null = null;
    if (x.target !== null) {
      check(x.target >= x.vref, 'The output can’t be below the reference voltage.', 'target');
      exact = (x.target - x.vref) / g;
      standard = exact > 0 ? nearestE(x.series, exact) : 0;
    } else exact = x.r2!;
    const output = x.vref + g * (standard ?? exact);
    const minInput = output + x.headroom;
    let heat: number | null = null;
    let efficiency: number | null = null;
    let note: string | null = null;
    if (x.vin !== null) {
      check(x.vin > output, 'The input voltage must be above the output.', 'vin');
      if (x.vin < minInput) note = 'Too little headroom. The regulator may drop out of regulation.';
      if (x.load !== null) {
        heat = (x.vin - output) * x.load + x.vin * g;
        efficiency = (100 * output * x.load) / (x.vin * (x.load + g));
      }
    }
    return {
      exact,
      output,
      standard,
      error: x.target === null ? null : (100 * (output - x.target)) / x.target,
      divider: g * 1000,
      minInput,
      heat,
      efficiency,
      note,
      solved: x.target === null ? 'output' : 'exact',
    };
  },
  examples: [
    {
      title: '5 V from a 12 V supply',
      inputs: { target: 5, vin: 12, load: 0.5 },
      outputs: {
        exact: 713.153724,
        standard: 715,
        output: 5.00970833,
        error: 0.194166667,
        heat: 3.55824583,
      },
    },
    {
      title: '240 Ω and 720 Ω',
      inputs: { r2: 720 },
      outputs: { output: 5.036, minInput: 8.036, standard: null, solved: 'output' },
    },
    {
      title: '9 V with 120 Ω and E24 parts',
      inputs: { target: 9, r1: 120, series: 'e24' },
      outputs: { exact: 740.44586, standard: 750, output: 9.1 },
    },
    {
      title: 'Ignoring adjust current',
      inputs: { target: 3.3, r1: 1000, vref: 0.8, iadj: 0 },
      outputs: { exact: 3125 },
    },
  ],
  refusals: [
    { inputs: { target: 1 }, message: 'reference voltage' },
    { inputs: {}, message: 'either' },
  ],
});
