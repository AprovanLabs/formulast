import { check, defineFormula, f } from 'formulast';
import { G0 } from '../_shared/air';

// Typical densities in kg/m³.
const TYPES = { powder: 60, fresh: 100, settled: 250, packed: 350, wet: 450, ice: 917 };
const IN = 0.0254,
  FT2 = 0.09290304,
  LB = 0.45359237,
  GAL = 3.785411784;
const us = (unit: string, extra: object = {}) => ({ units: { us: { unit, ...extra } } });

export default defineFormula({
  title: 'Snow water equivalent',
  summary:
    'Estimates how much water a layer of snow holds and how much it weighs on a roof or the ground.',
  about:
    'Snow water equivalent is the depth of water left if the snow melted. The same depth of snow can hold several times more or less water depending on its density, and the preset densities are only typical values. For a better figure, push a straight-sided tube through the full depth, melt the core, and enter the snow-to-water ratio. Drifts, ice layers, and rain falling on snow can make the load on parts of a roof much higher.',
  tags: [
    'snow water equivalent',
    'swe',
    'snow weight',
    'roof snow load',
    'snow to water ratio',
    'how much does snow weigh',
    'snow density',
    'snow load',
  ],
  equation:
    'SWE = depth·ρ snow ÷ ρ water = depth ÷ ratio\nmass per area = SWE·ρ water\nload = mass per area·g',
  sources: [
    { title: 'FEMA P-957, Snow Load Safety Guide (2013)' },
    { title: 'USDA NRCS, Snow Survey and Water Supply Forecasting' },
  ],
  caution:
    'An estimate only. If a roof sags, creaks, or cracks under snow, leave the building and call a qualified professional. Clearing roofs is hazardous.',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'us',
      options: { us: 'US (in, ft², lb)', metric: 'Metric (cm, m², kg)' },
    }),
    depth: f.number({
      label: 'Snow depth',
      unit: 'cm',
      min: 0.1,
      max: 3000,
      follows: us('in', { max: 1200 }),
    }),
    type: f.choice({
      label: 'Kind of snow',
      default: 'settled',
      options: {
        powder: 'Light, dry powder (60 kg/m³)',
        fresh: 'Typical fresh snow (100 kg/m³)',
        settled: 'Settled snow (250 kg/m³)',
        packed: 'Wind-packed snow (350 kg/m³)',
        wet: 'Wet, heavy snow (450 kg/m³)',
        ice: 'Solid ice (917 kg/m³)',
        custom: 'Enter a snow-to-water ratio',
      },
    }),
    ratio: f.optional(
      f.number({
        label: 'Snow-to-water ratio',
        min: 1.05,
        max: 50,
        when: { type: 'custom' },
        help: 'Depth of snow per unit depth of water, such as 10 for 10:1.',
      }),
    ),
    area: f.optional(
      f.number({
        label: 'Area covered',
        unit: 'm²',
        min: 0.01,
        max: 1e7,
        follows: us('ft²', { max: 1e8 }),
        help: 'Optional. For a roof, use the horizontal footprint.',
      }),
    ),
  },
  outputs: {
    water: f.number({
      label: 'Snow water equivalent',
      unit: 'mm',
      decimals: 1,
      follows: us('in', { decimals: 2 }),
    }),
    load: f.number({ label: 'Weight per area', unit: 'kg/m²', decimals: 1, follows: us('lb/ft²') }),
    pressure: f.number({ label: 'Load as pressure', unit: 'kPa', decimals: 2 }),
    total: f.optional(
      f.number({ label: 'Total weight', unit: 'kg', decimals: 0, follows: us('lb') }),
    ),
    tons: f.optional(
      f.number({
        label: 'Total weight in tons',
        unit: 't',
        decimals: 2,
        follows: us('short tons'),
      }),
    ),
    volume: f.optional(
      f.number({ label: 'Meltwater volume', unit: 'L', decimals: 0, follows: us('gal') }),
    ),
    density: f.number({ label: 'Snow density', unit: 'kg/m³', decimals: 0 }),
    used: f.text({ label: 'Snow-to-water ratio' }),
  },
  compute: (i) => {
    const imp = i.units === 'us';
    let rho: number;
    if (i.type === 'custom') {
      check(i.ratio !== null, 'Enter the snow-to-water ratio.', 'ratio');
      rho = 1000 / i.ratio;
    } else rho = TYPES[i.type];
    const d = imp ? i.depth * IN : i.depth / 100;
    const kgm2 = d * rho; // equals mm of water
    const a = i.area === null ? null : imp ? i.area * FT2 : i.area;
    const kg = a === null ? null : a * kgm2;
    return {
      water: imp ? kgm2 / 25.4 : kgm2,
      load: imp ? (kgm2 / LB) * FT2 : kgm2,
      pressure: (kgm2 * G0) / 1000,
      total: kg === null ? null : imp ? kg / LB : kg,
      tons: kg === null ? null : imp ? kg / LB / 2000 : kg / 1000,
      volume: kg === null ? null : imp ? kg / GAL : kg,
      density: rho,
      used: `${(1000 / rho).toFixed(1)} : 1`,
    };
  },
  examples: [
    {
      title: 'Two feet of settled snow on a roof',
      inputs: { depth: 24, area: 1500 },
      outputs: { water: 6, load: 31.2139803, total: 46820.9704 },
    },
    {
      title: 'Fresh snow in metric',
      inputs: { units: 'metric', depth: 30, type: 'fresh', area: 100 },
      outputs: { water: 30, total: 3000, pressure: 0.2941995 },
    },
    {
      title: 'Measured 12:1 ratio',
      inputs: { depth: 12, type: 'custom', ratio: 12, area: 1000 },
      outputs: { water: 1, volume: 623.376623 },
    },
    {
      title: 'An inch of ice',
      inputs: { depth: 1, type: 'ice' },
      outputs: { water: 0.917, load: 4.77053665 },
    },
  ],
});
