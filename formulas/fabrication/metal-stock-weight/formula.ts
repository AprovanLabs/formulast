import { check, defineFormula, f } from 'formulast';
import {
  KG_PER_LB,
  length,
  M_PER_FT,
  MM_PER_IN,
  measure,
  need,
  result,
  unitsField,
} from '../_shared/shop';

/** Typical densities in g/cm³. */
const METALS = {
  steel: ['Carbon steel', 7.85],
  ss304: ['Stainless steel 304', 7.9],
  ss316: ['Stainless steel 316', 8],
  castIron: ['Gray cast iron', 7.2],
  al6061: ['Aluminum 6061', 2.7],
  al7075: ['Aluminum 7075', 2.81],
  copper: ['Copper', 8.96],
  brass: ['Brass', 8.5],
  bronze: ['Tin bronze', 8.8],
  ti2: ['Titanium grade 2', 4.51],
  ti64: ['Titanium Ti-6Al-4V', 4.43],
  lead: ['Lead', 11.34],
} as const;
type Metal = keyof typeof METALS | 'custom';

const LB_IN3 = (MM_PER_IN / 10) ** 3 / 1000 / KG_PER_LB; // lb/in³ per g/cm³

export default defineFormula({
  title: 'Metal stock weight',
  summary: 'Works out the weight and cost of metal bar, tube, sheet, and angle from its size.',
  about:
    'Use this to price material or plan handling. Weight is the cross-section area times the length times a typical density for the alloy. Sections are treated as having sharp corners, so the figure can differ by a few percent from a mill table for hot-rolled angle, which has a root fillet, or for tube with rounded corners. Mill tolerances on thickness also shift real weights. For pipe, enter the actual outside diameter and wall, not the nominal size. Choose a custom density to use a value from a data sheet. Cost appears once you enter a price per weight.',
  tags: [
    'steel weight',
    'metal weight',
    'bar stock',
    'sheet metal weight',
    'tube weight',
    'angle iron',
    'weight per foot',
    'how much does steel weigh',
  ],
  equation:
    'weight = area × length × density\nround: π × d² ÷ 4\nhex: (√3 ÷ 2) × F²\nflat: w × t\nround tube: π × t × (d − t)\nrectangular tube: w × h − (w − 2t) × (h − 2t)\nangle: t × (a + b − t)',
  sources: [
    {
      title: 'Density of metals chart (EN 1993-1-1, EN 10088-1, and data sheet values)',
      url: 'https://spawacz.waw.pl/en/reference-tables/metal-density-chart/',
    },
    {
      title: 'Engineering Wiki: density of steel, aluminium and other materials',
      url: 'https://engineeringwiki.org/materials/properties/density',
    },
  ],
  inputs: {
    units: unitsField('Metric (mm, kg)', 'US (in, lb)'),
    shape: f.choice({
      label: 'Shape',
      default: 'round',
      options: {
        round: 'Round bar',
        hex: 'Hex bar',
        flat: 'Flat bar, square bar, or sheet',
        tube: 'Round tube or pipe',
        box: 'Square or rectangular tube',
        angle: 'Angle',
      },
    }),
    metal: f.choice<Metal>({
      label: 'Metal',
      default: 'steel',
      options: {
        ...(Object.fromEntries(
          Object.entries(METALS).map(([k, [n, d]]) => [k, `${n} (${d} g/cm³)`]),
        ) as Record<keyof typeof METALS, string>),
        custom: 'Custom density',
      },
    }),
    density: f.optional(
      measure('Custom density', ['g/cm³', 'lb/in³', 1 / LB_IN3], 0.5, 25, {
        when: { metal: 'custom' },
      }),
    ),
    diameter: f.optional(
      length('Diameter', 0.1, 5000, {
        when: { shape: ['round', 'tube', 'hex'] },
        help: 'Outside diameter for tube, or the distance across flats for hex bar.',
      }),
    ),
    width: f.optional(
      length('Width', 0.1, 10000, {
        when: { shape: ['flat', 'box', 'angle'] },
        help: 'Outside width, or the first leg of an angle.',
      }),
    ),
    height: f.optional(
      length('Height', 0.1, 10000, {
        when: { shape: ['box', 'angle'] },
        help: 'Outside height, or the second leg of an angle. Leave empty to match the width.',
      }),
    ),
    thickness: f.optional(
      length('Thickness or wall', 0.05, 5000, {
        when: { shape: ['flat', 'tube', 'box', 'angle'] },
      }),
    ),
    length: measure('Length of each piece', ['m', 'ft', M_PER_FT], 0.001, 10000),
    quantity: f.integer({ label: 'Quantity', min: 1, max: 100000, default: 1 }),
    pricePer: f.optional(
      f.money({
        label: 'Price per kg',
        min: 0,
        max: 100000,
        follows: { units: { us: { label: 'Price per lb' } } },
      }),
    ),
  },
  outputs: {
    total: result('Total weight', 'kg', 'lb'),
    each: result('Weight per piece', 'kg', 'lb'),
    perLength: result('Weight per length', 'kg/m', 'lb/ft'),
    area: result('Cross-section area', 'cm²', 'in²'),
    cost: f.optional(f.money({ label: 'Total cost' })),
  },
  compute: (i) => {
    const dim = (v: number | null, k: string, l: string) => need(v, k, l);
    let a: number;
    if (i.shape === 'round') a = (Math.PI * dim(i.diameter, 'diameter', 'diameter') ** 2) / 4;
    else if (i.shape === 'hex')
      a = (Math.sqrt(3) / 2) * dim(i.diameter, 'diameter', 'size across flats') ** 2;
    else if (i.shape === 'tube') {
      const d = dim(i.diameter, 'diameter', 'outside diameter');
      const t = dim(i.thickness, 'thickness', 'wall thickness');
      check(2 * t < d, 'The wall must be less than half the diameter.', 'thickness');
      a = Math.PI * t * (d - t);
    } else {
      const w = dim(i.width, 'width', 'width');
      const t = dim(i.thickness, 'thickness', 'thickness');
      const h = i.height ?? w;
      if (i.shape === 'flat') a = w * t;
      else if (i.shape === 'box') {
        check(
          2 * t < Math.min(w, h),
          'The wall must be less than half the smaller side.',
          'thickness',
        );
        a = w * h - (w - 2 * t) * (h - 2 * t);
      } else {
        check(t < Math.min(w, h), 'The thickness must be less than each leg.', 'thickness');
        a = t * (w + h - t);
      }
    }
    const us = i.units === 'us';
    const rho =
      i.metal === 'custom'
        ? dim(i.density, 'density', 'custom density')
        : METALS[i.metal][1] * (us ? LB_IN3 : 1);
    // mm² × g/cm³ ÷ 1000 = kg/m; in² × 12 × lb/in³ = lb/ft.
    const perLength = us ? a * 12 * rho : (a * rho) / 1000;
    const each = perLength * i.length;
    const total = each * i.quantity;
    return {
      total,
      each,
      perLength,
      area: us ? a : a / 100,
      cost: i.pricePer === null ? null : total * i.pricePer,
    };
  },
  examples: [
    {
      title: 'Three 50 mm steel bars',
      inputs: { diameter: 50, length: 6, quantity: 3, pricePer: 1.5 },
      outputs: {
        total: 277.4419012,
        each: 92.48063374,
        perLength: 15.41343896,
        area: 19.63495408,
        cost: 416.1628518,
      },
    },
    {
      title: 'Aluminum sheet, 4 × 8 ft',
      inputs: {
        units: 'us',
        shape: 'flat',
        metal: 'al6061',
        width: 48,
        thickness: 0.125,
        length: 8,
      },
      outputs: {
        total: 56.18516452,
        each: 56.18516452,
        perLength: 7.023145565,
        area: 6,
        cost: null,
      },
    },
    {
      title: 'Stainless round tube',
      inputs: { shape: 'tube', metal: 'ss304', diameter: 48.3, thickness: 3, length: 6 },
      outputs: {
        total: 20.23707173,
        each: 20.23707173,
        perLength: 3.372845289,
        area: 4.269424416,
        cost: null,
      },
    },
    {
      title: 'Rectangular steel tube',
      inputs: { shape: 'box', width: 80, height: 40, thickness: 4, length: 6, quantity: 2 },
      outputs: { total: 84.4032, each: 42.2016, perLength: 7.0336, area: 8.96, cost: null },
    },
    {
      title: 'Equal-leg angle, 2 in',
      inputs: { units: 'us', shape: 'angle', width: 2, thickness: 0.25, length: 20, pricePer: 0.9 },
      outputs: {
        total: 63.8098295,
        each: 63.8098295,
        perLength: 3.190491475,
        area: 0.9375,
        cost: 57.42884655,
      },
    },
    {
      title: 'Hex bar with a custom density',
      inputs: { shape: 'hex', metal: 'custom', density: 8.8, diameter: 20, length: 3 },
      outputs: {
        total: 9.145228264,
        each: 9.145228264,
        perLength: 3.048409421,
        area: 3.464101615,
        cost: null,
      },
    },
    {
      title: 'Steel plate',
      inputs: { shape: 'flat', width: 1000, thickness: 10, length: 2 },
      outputs: { total: 157, each: 157, perLength: 78.5, area: 100, cost: null },
    },
    {
      title: 'Unequal angle',
      inputs: { shape: 'angle', width: 75, height: 50, thickness: 6, length: 6 },
      outputs: { total: 33.6294, each: 33.6294, perLength: 5.6049, area: 7.14, cost: null },
    },
  ],
  refusals: [
    {
      inputs: { shape: 'tube', diameter: 20, thickness: 10, length: 1 },
      message: 'less than half',
    },
    { inputs: { length: 1 }, message: 'Enter the diameter' },
  ],
});
