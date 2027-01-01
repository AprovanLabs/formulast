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

const MIXED = [
  { count: 2, length: 48, width: 40, height: 48, weight: 800 },
  { count: 1, length: 48, width: 48, height: 36, weight: 240 },
];
const combined = (label: string) => ({ basis: { combined: { label } } });

export default defineFormula({
  title: 'Freight class',
  summary: 'Finds the density of each pallet or crate and its class on the 13-tier NMFC scale.',
  about:
    'Less-than-truckload carriers in the United States price many goods by freight class. Since July 2025 the National Motor Freight Classification has assigned density-based classes on a 13-tier scale, from class 400 below 1 lb/ft³ to class 50 at 50 lb/ft³ and above. Measure each handling unit at its widest points and include the pallet in both size and weight. Under NMFC Item 110, density is worked out for each handling unit separately. The combined density of the whole shipment may be used when the shipping papers show only a total weight. Some commodities have a fixed class, or a higher one because they are hard to handle, stow, or insure, so confirm the NMFC item number with your carrier.',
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
    {
      title: 'NMFTA Help Center: density of multiple handling units (NMFC Item 110, Sec. 8(d))',
      url: 'https://help.nmfta.org/hc/en-us/articles/38932020695195-How-to-classify-a-mixed-freight-package-skid-or-crate',
    },
  ],
  headline: 'lead',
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
    basis: f.choice({
      label: 'Work out density from',
      default: 'each',
      options: { each: 'Each handling unit', combined: 'Whole shipment combined' },
      help: 'Each unit is the NMFC rule. Use the combined figure only if the shipping papers show just a total weight.',
    }),
  },
  outputs: {
    freightClass: f.optional(
      f.number({ label: 'Freight class', follows: combined('Freight class (combined density)') }),
    ),
    classRange: f.optional(
      f.text({
        label: 'Freight classes across handling units',
        help: 'Each handling unit takes its own class, listed in the table.',
      }),
    ),
    density: f.optional(
      f.number({
        label: 'Density',
        unit: 'lb/ft³',
        decimals: 2,
        follows: combined('Combined density'),
      }),
    ),
    densityMetric: f.optional(
      f.number({
        label: 'Density in metric units',
        unit: 'kg/m³',
        decimals: 1,
        follows: combined('Combined density in metric units'),
      }),
    ),
    band: f.optional(f.text({ label: 'Density band' })),
    totalWeight: u.out('Total weight', 'kg', 'lb', 1),
    volumeFt3: f.number({ label: 'Total volume', unit: 'ft³', decimals: 2 }),
    volumeM3: f.number({ label: 'Total volume in cubic meters', unit: 'm³', decimals: 3 }),
    toNext: f.optional(
      u.out(
        'Extra weight per unit for next lower class',
        'kg',
        'lb',
        1,
        'Weight that would have to be added to each unit, at the same size, to reach the next denser band.',
      ),
    ),
    toNextTotal: f.optional(
      u.out(
        'Extra total weight for next lower class',
        'kg',
        'lb',
        1,
        'Weight that would have to be added to the shipment, at the same size, to reach the next denser band.',
      ),
    ),
    nextClass: f.optional(f.number({ label: 'Next lower class' })),
    rows: f.table({
      label: 'By handling unit',
      columns: {
        row: f.integer({ label: 'Row' }),
        count: f.integer({ label: 'Count' }),
        freightClass: f.number({ label: 'Class' }),
        density: f.number({ label: 'Density', unit: 'lb/ft³', decimals: 2 }),
        volume: f.number({ label: 'Volume each', unit: 'ft³', decimals: 2 }),
        nextClass: f.optional(f.number({ label: 'Next class' })),
        toNext: f.optional(u.out('Extra weight each', 'kg', 'lb', 1)),
      },
    }),
    lead: f.text({ label: 'Leading result' }),
  },
  compute: ({ units, pieces, basis }) => {
    const c = conv(units);
    const rate = (lb: number, ft3: number) => {
      const density = lb / ft3;
      check(
        density <= 1500,
        'That density is higher than any real freight. Check the sizes and weights.',
        'pieces',
      );
      const t = tier(density);
      const [low, freightClass] = SCALE[t];
      const next = t > 0 ? SCALE[t - 1] : null;
      return {
        density,
        freightClass,
        band: !next
          ? `${formatNumber(low)} lb/ft³ or more`
          : low === 0
            ? `Under ${formatNumber(next[0])} lb/ft³`
            : `${formatNumber(low)} to under ${formatNumber(next[0])} lb/ft³`,
        toNext: next ? c.mass((next[0] * ft3 - lb) * KG_PER_LB) : null,
        nextClass: next ? next[1] : null,
      };
    };
    const items = pieces.map((p) => {
      const m3 = (c.cm(p.length) * c.cm(p.width) * c.cm(p.height)) / 1e6;
      const kg = c.kg(p.weight);
      const ft3 = m3 / M3_PER_FT3;
      return { count: p.count, m3, kg, ft3, ...rate(kg / KG_PER_LB, ft3) };
    });
    const m3 = sum(items.map((i) => i.m3 * i.count));
    const kg = sum(items.map((i) => i.kg * i.count));
    const ft3 = m3 / M3_PER_FT3;
    const first = items[0];
    const alike = items.every((i) => i.m3 === first.m3 && i.kg === first.kg);
    const one = basis === 'combined' ? rate(kg / KG_PER_LB, ft3) : alike ? first : null;
    const classes = items.map((i) => i.freightClass);
    const lowest = Math.min(...classes);
    const highest = Math.max(...classes);
    const shared = one ?? (lowest === highest ? first : null);
    return {
      freightClass: shared?.freightClass ?? null,
      classRange: shared ? null : `${formatNumber(lowest)} to ${formatNumber(highest)}`,
      density: one?.density ?? null,
      densityMetric: one ? one.density * KG_M3_PER_LB_FT3 : null,
      band: shared?.band ?? null,
      totalWeight: c.mass(kg),
      volumeFt3: ft3,
      volumeM3: m3,
      toNext: basis === 'each' ? (one?.toNext ?? null) : null,
      toNextTotal: basis === 'combined' ? (one?.toNext ?? null) : null,
      nextClass: one?.nextClass ?? null,
      rows: items.map((i, k) => ({
        row: k + 1,
        count: i.count,
        freightClass: i.freightClass,
        density: i.density,
        volume: i.ft3,
        nextClass: one ? null : i.nextClass,
        toNext: one ? null : i.toNext,
      })),
      lead: shared ? 'freightClass' : 'classRange',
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
      inputs: { pieces: MIXED },
      outputs: {
        freightClass: null,
        classRange: '70 to 175',
        density: null,
        toNext: null,
        totalWeight: 1840,
        rows: [
          { freightClass: 70, density: 15, nextClass: 65, toNext: 400 },
          { freightClass: 175, density: 5, nextClass: 125, toNext: 48 },
        ],
      },
    },
    {
      title: 'Combined density, total weight only',
      inputs: { pieces: MIXED, basis: 'combined' },
      outputs: { freightClass: 92.5, density: 11.8965517241, toNextTotal: 16, nextClass: 85 },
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
        toNext: 91.99761776,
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
