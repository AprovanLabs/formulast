import { defineFormula, f } from 'formulast';
import {
  allUnits,
  everyUnit,
  FOOT,
  INCH,
  NIST,
  POUND,
  POUND_FORCE,
  unitInputs,
  unitOutputs,
} from '../_shared/convert';

// [name, symbol, factor, is kinematic]. Pa·s for dynamic, m²/s for kinematic.
const UNITS = {
  cp: ['Centipoise', 'cP', 1e-3, false],
  p: ['Poise', 'P', 0.1, false],
  pas: ['Pascal seconds', 'Pa·s', 1, false],
  mpas: ['Millipascal seconds', 'mPa·s', 1e-3, false],
  upas: ['Micropascal seconds', 'µPa·s', 1e-6, false],
  lbfts: ['Pounds per foot second', 'lb/(ft·s)', POUND / FOOT, false],
  lbfth: ['Pounds per foot hour', 'lb/(ft·h)', POUND / FOOT / 3600, false],
  lbfft: ['Pound-force seconds per square foot', 'lbf·s/ft²', POUND_FORCE / FOOT ** 2, false],
  reyn: ['Reyn, pound-force seconds per square inch', 'reyn', POUND_FORCE / INCH ** 2, false],
  cst: ['Centistokes', 'cSt', 1e-6, true],
  st: ['Stokes', 'St', 1e-4, true],
  mm2s: ['Square millimeters per second', 'mm²/s', 1e-6, true],
  m2s: ['Square meters per second', 'm²/s', 1, true],
  ft2s: ['Square feet per second', 'ft²/s', FOOT ** 2, true],
  ft2h: ['Square feet per hour', 'ft²/h', FOOT ** 2 / 3600, true],
  in2s: ['Square inches per second', 'in²/s', INCH ** 2, true],
} as const;
type U = keyof typeof UNITS;

export default defineFormula({
  title: 'Viscosity conversion',
  summary: 'Converts dynamic and kinematic viscosity units, and between the two using density.',
  about:
    'Dynamic viscosity, in centipoise or pascal seconds, measures a fluid’s resistance to flow. Kinematic viscosity, in centistokes or mm²/s, is that resistance divided by density and is what oil data sheets usually list. One centipoise equals one mPa·s and one centistoke equals one mm²/s. Moving between the two families needs the fluid’s density at the same temperature. Water is near 1 cP and 1 cSt at 20 °C. Saybolt seconds and other efflux-cup scales are not covered.',
  tags: [
    'viscosity',
    'cst to cp',
    'cp to cst',
    'centipoise',
    'centistokes',
    'kinematic viscosity',
    'dynamic viscosity',
    'mpa.s',
    'mm2/s',
    'how to convert cst to cp',
  ],
  equation: 'kinematic viscosity = dynamic viscosity ÷ density\ncSt = cP ÷ density (g/cm³)',
  sources: [NIST],
  inputs: {
    ...unitInputs<U>(UNITS, 'Viscosity', 0, 1e15),
    density: f.number({
      label: 'Fluid density',
      unit: 'kg/m³',
      min: 0.01,
      max: 25000,
      default: 1000,
      help: 'Needed only between dynamic and kinematic units. Water is about 1,000 and motor oil about 850 to 900.',
    }),
  },
  outputs: { ...unitOutputs, all: allUnits },
  compute: ({ value, from, to, density }) => {
    const [, , k, kin] = UNITS[from];
    const base = value * k;
    const into = (u: U) => {
      if (u === from) return value;
      const [, , k2, kin2] = UNITS[u];
      const v = kin === kin2 ? base : kin2 ? base / density : base * density;
      return v / k2;
    };
    return { result: into(to), unit: UNITS[to][1], all: everyUnit<U>(UNITS, into) };
  },
  examples: [
    {
      title: 'Hydraulic oil in centipoise',
      inputs: { value: 46, from: 'cst', to: 'cp', density: 870 },
      outputs: { result: 40.02 },
    },
    {
      title: 'Centistokes to SI',
      inputs: { value: 100, from: 'cst', to: 'm2s' },
      outputs: { result: 0.0001 },
      tolerance: 1e-12,
    },
    {
      title: 'Poise to pascal seconds',
      inputs: { value: 5, from: 'p', to: 'pas' },
      outputs: { result: 0.5 },
    },
    {
      title: 'Centipoise to centistokes',
      inputs: { value: 200, from: 'cp', to: 'cst', density: 800 },
      outputs: { result: 250 },
    },
    {
      title: 'Pound-force seconds per square foot',
      inputs: { value: 1, from: 'lbfft', to: 'pas' },
      outputs: { result: 47.88026 },
      tolerance: 0.00001,
    },
    {
      title: 'Pounds per foot hour',
      inputs: { value: 1000, from: 'lbfth', to: 'pas' },
      outputs: { result: 0.4133789 },
      tolerance: 0.0000001,
    },
    {
      title: 'Square feet per hour',
      inputs: { value: 1, from: 'ft2h', to: 'cst' },
      outputs: { result: 25.8064 },
    },
  ],
});
