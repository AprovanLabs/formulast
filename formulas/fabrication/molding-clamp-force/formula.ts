import { defineFormula, f } from 'formulast';
import { inUs, KN_PER_TONNE, KN_PER_US_TON, measure, result, unitsField } from '../_shared/shop';

/** bar per US ton/in². */
const BAR = 2000 * 0.06894757293168;

export default defineFormula({
  title: 'Molding clamp force',
  summary: 'Estimates the clamp tonnage needed to hold an injection mold closed.',
  about:
    'Clamp force is the projected area of every cavity and the cold runner, seen in the direction the mold opens, times the average pressure in the cavity. Subtract through-holes, and leave out hot runners. The default of 3 US tons/in² (about 414 bar) is a middle starting point. Published factors run from 2 to 8 US tons/in² (roughly 275 to 1,100 bar): low for easy-flowing resins such as polyethylene, around 5 for polycarbonate, and higher for thin walls or long flow paths. Use the resin supplier’s figure or a flow simulation when you have one. This is cavity pressure, well below the injection pressure at the nozzle. A 10% safety margin is added by default.',
  tags: [
    'clamp tonnage',
    'clamping force',
    'injection molding',
    'injection moulding',
    'projected area',
    'press size',
    'cavity pressure',
    'what size molding machine',
  ],
  equation:
    'A = part area × cavities + runner area\nF = A × p × (1 + margin)\n1 US ton/in² = 137.9 bar\ntonnes = cm² × bar ÷ 980.665',
  sources: [
    { title: 'IPLAS: Ask Doc, Clamp Tonnage', url: 'https://www.iplas.com/clmptonn.html' },
    {
      title: 'Plastic Design: Clamp Tonnage',
      url: 'https://www.plasticdesign.com/wp-content/uploads/clamp_tonnage.pdf',
    },
  ],
  caution:
    'An estimate for machine selection. Too little clamp causes flash, and too much can damage the mold or vents. Confirm with the mold designer.',
  inputs: {
    units: unitsField('Metric (cm², bar)', 'US (in², US tons)'),
    area: measure('Projected area per part', ['cm²', 'in²', 6.4516], 0.1, 100000),
    cavities: f.integer({ label: 'Cavities', min: 1, max: 512, default: 1 }),
    runner: measure('Cold runner area', ['cm²', 'in²', 6.4516], 0, 10000, {
      default: 0,
      us: 0,
      help: 'Total for the whole mold. Leave 0 for a hot runner.',
    }),
    pressure: f.number({
      label: 'Average cavity pressure',
      unit: 'bar',
      min: 50,
      max: 2500,
      default: 414,
      follows: inUs({ label: 'Clamp factor', unit: 'US tons/in²', min: 0.5, max: 20, default: 3 }),
    }),
    margin: f.percent({ label: 'Safety margin', min: 0, max: 100, default: 10 }),
  },
  outputs: {
    clamp: result('Clamp force with margin', 'tonnes', 'US tons', 1),
    base: result('Clamp force without margin', 'tonnes', 'US tons', 1),
    force: f.number({ label: 'Clamp force with margin (kN)', unit: 'kN', decimals: 0 }),
    total: result('Total projected area', 'cm²', 'in²', 1),
    equivalent: f.number({
      label: 'Equivalent clamp factor',
      unit: 'US tons/in²',
      decimals: 2,
      follows: inUs({ label: 'Equivalent cavity pressure', unit: 'bar', decimals: 0 }),
    }),
  },
  compute: ({ units, area, cavities, runner, pressure, margin }) => {
    const us = units === 'us';
    const total = area * cavities + runner;
    const base = us ? total * pressure : (total * pressure) / 100 / KN_PER_TONNE;
    const clamp = base * (1 + margin / 100);
    return {
      clamp,
      base,
      force: clamp * (us ? KN_PER_US_TON : KN_PER_TONNE),
      total,
      equivalent: us ? pressure * BAR : pressure / BAR,
    };
  },
  examples: [
    {
      title: 'Four-cavity mold',
      inputs: { area: 60, cavities: 4, runner: 20 },
      outputs: { clamp: 120.7384785, base: 109.7622532, force: 1184.04, total: 260 },
    },
    {
      title: '6 × 6 in polycarbonate part',
      inputs: { units: 'us', area: 36, pressure: 5 },
      outputs: { clamp: 198.0, base: 180.0, force: 1761.49576, total: 36 },
    },
    {
      title: 'Eight cavities in polypropylene',
      inputs: { units: 'us', area: 4, cavities: 8, runner: 6 },
      outputs: { clamp: 125.4, base: 114, force: 1115.613981, total: 38 },
    },
    {
      title: 'Large panel without margin',
      inputs: { area: 1200, pressure: 350, margin: 0 },
      outputs: { clamp: 428.2808095, base: 428.2808095, force: 4200, total: 1200 },
    },
  ],
});
