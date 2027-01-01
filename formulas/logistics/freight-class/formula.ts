import { check, defineFormula, f, formatNumber, sum } from 'formulast';
import {
  byUnits,
  conv,
  KG_M3_PER_LB_FT3,
  KG_PER_LB,
  M3_PER_FT3,
  unitsInput,
} from '../_shared/units';

const u = byUnits('us');

/** Lower bound in lb/ft³ and class, densest first. */
const SCALE: [number, number][] = [
  [50, 50],
  [35, 55],
  [30, 60],
  [22.5, 65],
  [15, 70],
  [12, 85],
  [10, 92.5],
  [8, 100],
  [6, 125],
  [4, 175],
  [2, 250],
  [1, 300],
  [0, 400],
];
const tier = (d: number) => SCALE.findIndex(([low]) => d >= low - 1e-9);

export default defineFormula({
  title: 'Freight class',
  summary: 'Finds the density of a palletized shipment and its class on the 13-tier NMFC scale.',
  about:
    'Less-than-truckload carriers in the United States price many goods by freight class. Since July 2025 the National Motor Freight Classification has assigned density-based classes on a 13-tier scale, from class 400 below 1 lb/ft³ to class 50 at 50 lb/ft³ and above. Measure each handling unit at its widest points and include the pallet in both size and weight. The overall class uses the combined density of all units. Some commodities have a fixed class, or a higher one because they are hard to handle, stow, or insure, so confirm the NMFC item number with your carrier.',
  tags: [
    'freight class',
    'nmfc',
    'ltl',
    'freight density',
    'pcf',
    'pounds per cubic foot',
    'what is my freight class',
    'pallet density',
    'trucking',
  ],
  equation: 'density (lb/ft³) = weight (lb) ÷ (length × width × height in inches ÷ 1,728)',
  sources: [
    {
      title: 'NMFTA: Decoding density',
      url: 'https://nmfta.org/news/decoding-density-the-freight-factor-you-cant-afford-to-overlook/',
    },
  ],
  inputs: {
    units: unitsInput('us'),
    pieces: f.table({
      label: 'Handling units',
      help: 'One row for each size of pallet or crate. Weight is for one unit, pallet included.',
      min: 1,
      max: 50,
      columns: {
        count: f.integer({ label: 'Count', min: 1, max: 1000, default: 1 }),
        length: u.size('Length', 'cm', 'in', 1, 5000),
        width: u.size('Width', 'cm', 'in', 1, 5000),
        height: u.size('Height', 'cm', 'in', 1, 5000),
        weight: u.size('Weight each', 'kg', 'lb', 0.1, 100000),
      },
    }),
  },
  outputs: {
    freightClass: f.number({ label: 'Freight class' }),
    density: f.number({ label: 'Density', unit: 'lb/ft³', decimals: 2 }),
    densityMetric: f.number({ label: 'Density in metric units', unit: 'kg/m³', decimals: 1 }),
    band: f.text({ label: 'Density band' }),
    totalWeight: u.out('Total weight', 'kg', 'lb', 1),
    volumeFt3: f.number({ label: 'Total volume', unit: 'ft³', decimals: 2 }),
    volumeM3: f.number({ label: 'Total volume in cubic meters', unit: 'm³', decimals: 3 }),
    toNext: f.optional(
      u.out(
        'Extra weight for the next lower class',
        'kg',
        'lb',
        1,
        'Weight that would have to be added, at the same size, to reach the next denser band.',
      ),
    ),
    nextClass: f.optional(f.number({ label: 'Next lower class' })),
    rows: f.table({
      label: 'By handling unit',
      columns: {
        row: f.integer({ label: 'Row' }),
        count: f.integer({ label: 'Count' }),
        volume: f.number({ label: 'Volume each', unit: 'ft³', decimals: 2 }),
        density: f.number({ label: 'Density', unit: 'lb/ft³', decimals: 2 }),
        freightClass: f.number({ label: 'Class' }),
      },
    }),
  },
  compute: ({ units, pieces }) => {
    const c = conv(units);
    const items = pieces.map((p) => {
      const m3 = (c.cm(p.length) * c.cm(p.width) * c.cm(p.height)) / 1e6;
      const kg = c.kg(p.weight);
      return { count: p.count, m3, kg, ft3: m3 / M3_PER_FT3, lb: kg / KG_PER_LB };
    });
    const m3 = sum(items.map((i) => i.m3 * i.count));
    const kg = sum(items.map((i) => i.kg * i.count));
    const ft3 = m3 / M3_PER_FT3;
    const lb = kg / KG_PER_LB;
    const density = lb / ft3;
    check(
      density <= 1500,
      'That density is higher than any real freight. Check the sizes and weights.',
      'pieces',
    );
    const t = tier(density);
    const [low, freightClass] = SCALE[t];
    const next = t > 0 ? SCALE[t - 1] : null;
    const n = (x: number) => formatNumber(x);
    return {
      freightClass,
      density,
      densityMetric: density * KG_M3_PER_LB_FT3,
      band: next
        ? low === 0
          ? `Under ${n(next[0])} lb/ft³`
          : `${n(low)} to under ${n(next[0])} lb/ft³`
        : `${n(low)} lb/ft³ or more`,
      totalWeight: c.mass(kg),
      volumeFt3: ft3,
      volumeM3: m3,
      toNext: next ? c.mass((next[0] * ft3 - lb) * KG_PER_LB) : null,
      nextClass: next ? next[1] : null,
      rows: items.map((i, k) => ({
        row: k + 1,
        count: i.count,
        volume: i.ft3,
        density: i.lb / i.ft3,
        freightClass: SCALE[tier(i.lb / i.ft3)][1],
      })),
    };
  },
  examples: [
    {
      title: 'One standard pallet',
      inputs: { pieces: [{ count: 1, length: 48, width: 40, height: 60, weight: 410 }] },
      outputs: {
        freightClass: 125,
        density: 6.15,
        volumeFt3: 66.6666666667,
        toNext: 123.3333333333,
        nextClass: 100,
      },
    },
    {
      title: 'Two pallet sizes',
      inputs: {
        pieces: [
          { count: 2, length: 48, width: 40, height: 48, weight: 800 },
          { count: 1, length: 48, width: 48, height: 36, weight: 240 },
        ],
      },
      outputs: { freightClass: 92.5, density: 11.8965517241, totalWeight: 1840 },
    },
    {
      title: 'Euro pallet in metric units',
      inputs: {
        units: 'metric',
        pieces: [{ count: 3, length: 120, width: 80, height: 150, weight: 600 }],
      },
      outputs: {
        freightClass: 65,
        density: 26.01165024,
        densityMetric: 416.6666666667,
        volumeM3: 4.32,
      },
    },
  ],
  refusals: [
    {
      inputs: { pieces: [{ count: 1, length: 1, width: 1, height: 1, weight: 500 }] },
      message: 'density',
    },
  ],
});
