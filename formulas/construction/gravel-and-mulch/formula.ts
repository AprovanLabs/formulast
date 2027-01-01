import { check, defineFormula, f, formatNumber } from 'formulast';
import {
  areaOut,
  areas,
  byUnits,
  CUFT,
  CUYD,
  cost,
  costOf,
  dim,
  dimWhen,
  LB,
  price,
  scale,
  sized,
  unitsInput,
  up,
  waste,
} from '../_shared/units';

// Loose bulk density in kg/m³.
const MATERIALS = {
  gravel: ['Gravel, dry (6–50 mm)', 1690],
  wetGravel: ['Gravel, wet (6–50 mm)', 2020],
  crushed: ['Crushed stone', 1600],
  pitRun: ['Pit-run gravel', 1930],
  sand: ['Sand, dry', 1420],
  dampSand: ['Sand, damp', 1690],
  topsoil: ['Topsoil', 950],
  loam: ['Loam', 1250],
  woodChips: ['Wood chips, green', (473 * LB) / CUYD],
} as const;
type Material = keyof typeof MATERIALS;

export default defineFormula({
  title: 'Gravel and mulch',
  summary: 'Works out the volume, weight, and bag count of gravel, sand, soil, or mulch.',
  about:
    'Multiplies the area by the depth you want, then converts that volume to weight with a typical loose density. Moisture and grading change weight a lot, so enter your supplier’s figure when you have one. Mulch is usually sold by volume; the wood chip density here is for fresh chips, and bagged bark can be heavier. For a compacted gravel base, add 10 to 20% extra.',
  tags: [
    'gravel',
    'mulch',
    'topsoil',
    'sand',
    'landscaping',
    'cubic yards',
    'driveway',
    'garden bed',
    'crushed stone',
    'how much gravel do i need',
  ],
  equation:
    'volume = area × depth × (1 + extra)\nweight = volume × density\nbags = ceil(volume ÷ bag size)',
  sources: [
    {
      title: 'Caterpillar, Earthwork volumes reference tables',
      url: 'https://www.cat.com/en_US/articles/ci-articles/earthwork-volumes-reference-tables.html',
    },
    {
      title: 'US EPA, Volume-to-Weight Conversion Factors (2016)',
      url: 'https://www.epa.gov/sites/default/files/2016-04/documents/volume_to_weight_conversion_factors_memorandum_04192016_508fnl.pdf',
    },
  ],
  inputs: {
    units: unitsInput('m, cm', 'ft, in'),
    material: f.choice({
      label: 'Material',
      default: 'gravel',
      options: Object.fromEntries(Object.entries(MATERIALS).map(([k, v]) => [k, v[0]])) as Record<
        Material,
        string
      >,
    }),
    shape: f.choice({
      label: 'Shape',
      default: 'rect',
      options: { rect: 'Rectangle', round: 'Circle', area: 'Known area' },
    }),
    length: dimWhen({ shape: ['rect', 'round'] }, 'Length or diameter', 'm', 'ft'),
    width: dimWhen({ shape: 'rect' }, 'Width', 'm', 'ft'),
    known: dimWhen({ shape: 'area' }, 'Known area', 'm²', 'ft²', 0.01, 1e7),
    depth: dim('Depth', 'cm', 'in', 0.1, 1000),
    extra: waste(10, 'Extra for settling, compaction, and uneven ground.'),
    bag: sized('Bag size', 'L', 'ft³', 25, 0.5, 0.05, 10000, true),
    density: f.optional(
      f.number({
        ...byUnits('kg/m³', 'lb/yd³'),
        label: 'Custom density',
        min: 5,
        max: 10000,
        advanced: true,
        help: ' Replaces the typical value.',
      }),
    ),
    priceEach: price('Price per m³', 'Price per yd³'),
  },
  outputs: {
    amount: f.text({ label: 'Amount to order' }),
    m3: f.number({ label: 'Volume', unit: 'm³', decimals: 2 }),
    yd3: f.number({ label: 'Volume in cubic yards', unit: 'yd³', decimals: 2 }),
    ft3: f.number({ label: 'Volume in cubic feet', unit: 'ft³', decimals: 1 }),
    tonnes: f.number({ label: 'Weight', unit: 't', decimals: 2 }),
    tons: f.number({ label: 'Weight in US tons', unit: 'short tons', decimals: 2 }),
    bags: f.integer({ label: 'Bags' }),
    used: f.number({ label: 'Density used', unit: 'kg/m³', decimals: 0 }),
    ...areaOut,
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    let area: number;
    if (i.shape === 'area') {
      check(i.known !== null, 'Enter the known area.', 'known');
      area = s.area(i.known);
    } else {
      check(i.length !== null, 'Enter the length or diameter.', 'length');
      if (i.shape === 'round') area = (Math.PI * s.long(i.length) ** 2) / 4;
      else {
        check(i.width !== null, 'Enter the width.', 'width');
        area = s.long(i.length) * s.long(i.width);
      }
    }
    const m3 = area * s.mid(i.depth) * (1 + i.extra / 100);
    const used =
      i.density === null ? MATERIALS[i.material][1] : s.us ? (i.density * LB) / CUYD : i.density;
    const tonnes = (m3 * used) / 1000;
    const tons = (m3 * used) / LB / 2000;
    const yd3 = m3 / CUYD;
    const bag = i.bag;
    const n = (x: number) => formatNumber(x, { decimals: 2 });
    return {
      amount: s.us ? `${n(yd3)} yd³, ${n(tons)} tons` : `${n(m3)} m³, ${n(tonnes)} t`,
      m3,
      yd3,
      ft3: m3 / CUFT,
      tonnes,
      tons,
      bags: up(m3 / (s.us ? bag * CUFT : bag / 1000)),
      used,
      ...areas(area),
      cost: costOf(i.priceEach, s.us ? yd3 : m3),
    };
  },
  examples: [
    {
      title: 'Gravel path, 10 × 1.2 m',
      inputs: { length: 10, width: 1.2, depth: 5 },
      outputs: { m3: 0.66, tonnes: 1.1154, bags: 27 },
    },
    {
      title: 'Crushed stone driveway',
      inputs: {
        units: 'imperial',
        material: 'crushed',
        length: 40,
        width: 12,
        depth: 4,
        extra: 0,
        priceEach: 50,
      },
      outputs: { ft3: 160, yd3: 5.92592593, tons: 8.0, cost: 296.296296 },
      tolerance: 0.01,
    },
    {
      title: 'Round mulch bed',
      inputs: { material: 'woodChips', shape: 'round', length: 4, depth: 7.5, extra: 0, bag: 50 },
      outputs: { m3: 0.942477796, bags: 19 },
    },
    {
      title: 'Custom density',
      inputs: { units: 'imperial', shape: 'area', known: 324, depth: 12, extra: 0, density: 2500 },
      outputs: { yd3: 12, tons: 15 },
    },
    {
      title: 'Known area of 20 m²',
      inputs: { shape: 'area', known: 20, depth: 5, extra: 0 },
      outputs: { m3: 1, bags: 40 },
    },
    {
      title: 'Round bed in feet',
      inputs: { units: 'imperial', shape: 'round', length: 6, depth: 3, extra: 0 },
      outputs: { areaFt2: 28.2743339, ft3: 7.06858347 },
    },
  ],
  refusals: [{ inputs: { length: 5, depth: 5 }, message: 'width' }],
});
