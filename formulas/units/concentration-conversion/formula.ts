import { defineFormula, f } from 'formulast';
import {
  allUnits,
  everyUnit,
  GRAIN,
  NIST,
  OUNCE,
  POUND,
  UK_GALLON,
  US_GALLON,
  unitInputs,
  unitOutputs,
} from '../_shared/convert';

const GAL = US_GALLON * 1000;
// [name, symbol, factor, true when a mass fraction]. Fractions in mg/kg, volumes in mg/L.
const UNITS = {
  ppm: ['Parts per million by mass', 'ppm', 1, true],
  ppb: ['Parts per billion by mass', 'ppb', 1e-3, true],
  ppt: ['Parts per trillion by mass', 'ppt', 1e-6, true],
  pct: ['Percent by mass', '% w/w', 1e4, true],
  permille: ['Parts per thousand by mass', '‰', 1e3, true],
  mgkg: ['Milligrams per kilogram', 'mg/kg', 1, true],
  gkg: ['Grams per kilogram', 'g/kg', 1e3, true],
  ugkg: ['Micrograms per kilogram', 'µg/kg', 1e-3, true],
  mgl: ['Milligrams per liter', 'mg/L', 1, false],
  gl: ['Grams per liter', 'g/L', 1e3, false],
  ugl: ['Micrograms per liter', 'µg/L', 1e-3, false],
  ngl: ['Nanograms per liter', 'ng/L', 1e-6, false],
  mgml: ['Milligrams per milliliter', 'mg/mL', 1e3, false],
  g100ml: ['Grams per 100 mL', 'g/100 mL', 1e4, false],
  mgdl: ['Milligrams per deciliter', 'mg/dL', 10, false],
  kgm3: ['Kilograms per cubic meter', 'kg/m³', 1e3, false],
  gpg: ['Grains per US gallon', 'gpg', (GRAIN * 1e6) / GAL, false],
  ozgal: ['Ounces per US gallon', 'oz/gal', (OUNCE * 1e6) / GAL, false],
  lbgal: ['Pounds per US gallon', 'lb/gal', (POUND * 1e6) / GAL, false],
  gpguk: ['Grains per imperial gallon', 'gr/imp gal', (GRAIN * 1e6) / (UK_GALLON * 1000), false],
} as const;
type U = keyof typeof UNITS;

export default defineFormula({
  title: 'Concentration conversion',
  summary: 'Converts concentration among ppm, ppb, percent, mg/L, and grains per gallon.',
  about:
    'Useful for water hardness, water treatment, and lab or product specifications. Parts per million, parts per billion, and percent are read here as shares by mass. In dilute water solutions 1 ppm is about 1 mg/L, because a liter of water weighs about a kilogram. For denser or lighter liquids, set the density of the solution. Water softener ratings use grains per US gallon, about 17.1 mg/L each. Gases in air are usually quoted by volume, which this does not cover.',
  tags: [
    'ppm to mg/l',
    'ppm to percent',
    'ppb to ppm',
    'grains per gallon',
    'gpg to ppm',
    'water hardness',
    'mg/l to ppm',
    'concentration',
    'parts per million',
    'how many ppm in 1 percent',
  ],
  equation:
    '1% = 10,000 ppm\n1 ppm = 1 mg/kg = 1,000 ppb\nmg/L = ppm × density (kg/L)\n1 grain per US gallon = 17.118 mg/L',
  sources: [NIST],
  inputs: {
    ...unitInputs<U>(UNITS, 'Concentration', 0, 1e15),
    density: f.number({
      label: 'Density of the solution',
      unit: 'kg/L',
      min: 0.1,
      max: 25,
      step: 0.01,
      default: 1,
      advanced: true,
      help: 'Leave at 1 for dilute water solutions. Seawater is about 1.025.',
    }),
  },
  outputs: { ...unitOutputs, all: allUnits },
  compute: ({ value, from, to, density }) => {
    const [, , k, mass] = UNITS[from];
    const mgl = value * k * (mass ? density : 1);
    const into = (u: U) => (u === from ? value : (UNITS[u][3] ? mgl / density : mgl) / UNITS[u][2]);
    return { result: into(to), unit: UNITS[to][1], all: everyUnit<U>(UNITS, into) };
  },
  examples: [
    {
      title: 'Water hardness in mg/L',
      inputs: { value: 10, from: 'gpg', to: 'mgl' },
      outputs: { result: 171.1806 },
      tolerance: 0.0001,
    },
    {
      title: 'Percent to ppm',
      inputs: { value: 0.5, from: 'pct', to: 'ppm' },
      outputs: { result: 5000 },
    },
    {
      title: 'ppb to micrograms per liter',
      inputs: { value: 15, from: 'ppb', to: 'ugl' },
      outputs: { result: 15 },
    },
    {
      title: 'mg/L to grains per gallon',
      inputs: { value: 342.36, from: 'mgl', to: 'gpg' },
      outputs: { result: 20 },
      tolerance: 0.001,
    },
    {
      title: 'Salinity of seawater',
      inputs: { value: 35, from: 'permille', to: 'gl', density: 1.025 },
      outputs: { result: 35.875 },
    },
    {
      title: 'Ounces per gallon',
      inputs: { value: 1, from: 'ozgal', to: 'gl' },
      outputs: { result: 7.489152 },
      tolerance: 0.00001,
    },
  ],
});
