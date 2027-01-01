import { check, defineFormula, f } from 'formulast';
import { extra, MAX, money, rate } from '../_shared/money';

const metric = { unit: { sqm: { unit: 'm²' } } };

export default defineFormula({
  title: 'Commercial lease cost',
  summary:
    'Totals the cost of a commercial lease over its term, with load factor, yearly escalations, and pass-through charges.',
  about:
    'Commercial rent is charged on rentable area, which adds a share of lobbies, corridors, and restrooms to the space you occupy. Enter that markup as a percentage: an R/U factor of 1.15 is 15%. Base rent steps up on each anniversary, either by a compounding percentage or by a fixed amount. Pass-through charges such as taxes, insurance, and common area maintenance apply to the same rentable area and keep running during free months. For a gross lease, enter only the increases over the base year that you expect to pay. Free months come off the start of the term. Totals are undiscounted.',
  tags: [
    'commercial lease',
    'office lease',
    'occupancy cost',
    'triple net lease',
    'nnn',
    'cam charges',
    'load factor',
    'rentable square feet',
    'rent escalation',
    'retail lease',
  ],
  equation:
    'rentable area = usable area × (1 + load factor)\nbase rent in year k = rent × (1 + escalation)^(k − 1), or rent + step × (k − 1)\nyearly cost = rentable area × (base rent × paid months ÷ 12 + pass-through) + other costs\ntotal = sum of yearly costs + upfront costs',
  sources: [
    {
      title: 'U.S. General Services Administration, Global Lease Template L100, Common Area Factor',
      url: 'https://www.gsa.gov/system/files/Global%20Lease%20Template%20L100%20%28May%202026%29_0.pdf',
    },
  ],
  inputs: {
    unit: f.choice({
      label: 'Area unit',
      default: 'sqft',
      options: { sqft: 'Square feet', sqm: 'Square meters' },
    }),
    area: f.number({
      label: 'Usable area',
      unit: 'ft²',
      min: 1,
      max: 1e8,
      follows: metric,
      help: 'Or the rentable area, with the load factor left at 0.',
    }),
    load: rate('Load factor', {
      default: 0,
      step: 1,
      help: 'Markup from usable to rentable area. Enter 15 for an R/U factor of 1.15.',
    }),
    quoted: f.choice({
      label: 'Rates per unit of area are quoted',
      default: 'year',
      options: { year: 'Per year', month: 'Per month' },
    }),
    rent: f.money({
      label: 'Base rent per unit of area',
      min: 0.01,
      max: 1e6,
      follows: {
        quoted: {
          year: { label: 'Base rent per unit of area, per year' },
          month: { label: 'Base rent per unit of area, per month' },
        },
      },
    }),
    years: f.integer({ label: 'Lease term', unit: 'years', min: 1, max: 30, default: 5 }),
    escalation: f.choice({
      label: 'Yearly rent increase',
      default: 'percent',
      options: { percent: 'Percentage', fixed: 'Fixed amount per unit of area' },
    }),
    escalate: f.percent({
      label: 'Increase each year',
      min: 0,
      max: 25,
      step: 0.25,
      default: 3,
      when: { escalation: 'percent' },
    }),
    stepUp: f.money({
      label: 'Increase each year, per unit of area',
      min: 0,
      max: 1e5,
      step: 0.25,
      default: 0.5,
      when: { escalation: 'fixed' },
      help: 'In the same yearly or monthly terms as the base rent.',
    }),
    opex: extra('Pass-through charges per unit of area', {
      max: 1e6,
      help: 'Taxes, insurance, and CAM, in the same yearly or monthly terms as the base rent.',
    }),
    opexGrowth: rate('Yearly growth in pass-through charges', { max: 25, default: 3 }),
    free: f.integer({
      label: 'Months of free base rent',
      unit: 'months',
      min: 0,
      max: 60,
      default: 0,
    }),
    other: extra('Other costs per month', {
      advanced: true,
      help: 'Parking, utilities, and similar. Held flat.',
    }),
    upfront: f.money({
      label: 'Net upfront costs',
      min: -MAX,
      max: MAX,
      default: 0,
      advanced: true,
      help: 'Build-out and moving costs minus any tenant improvement allowance.',
    }),
  },
  outputs: {
    total: money('Total occupancy cost'),
    first: money('Monthly cost in year 1', 'Before free months are taken off.'),
    average: money('Average monthly cost'),
    last: money('Monthly cost in the final year', 'Before free months are taken off.'),
    rentable: f.number({ label: 'Rentable area', unit: 'ft²', decimals: 0, follows: metric }),
    base: money('Total base rent'),
    passThrough: money('Total pass-through charges'),
    otherTotal: f.optional(money('Total other costs')),
    perRentable: f.money({
      label: 'Average yearly cost per rentable ft²',
      follows: { unit: { sqm: { label: 'Average yearly cost per rentable m²' } } },
    }),
    perUsable: f.money({
      label: 'Average yearly cost per usable ft²',
      follows: { unit: { sqm: { label: 'Average yearly cost per usable m²' } } },
    }),
    schedule: f.table({
      label: 'Cost by lease year',
      columns: {
        year: f.integer({ label: 'Year' }),
        rentRate: f.money({
          label: 'Yearly rent per ft²',
          follows: { unit: { sqm: { label: 'Yearly rent per m²' } } },
        }),
        baseRent: money('Base rent'),
        charges: money('Charges and other'),
        cost: money('Total'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'schedule',
    x: 'year',
    y: ['baseRent', 'charges'],
    title: 'Cost in each lease year',
  },
  compute: (i) => {
    check(
      i.free <= i.years * 12,
      'Free months can’t be more than the length of the lease.',
      'free',
    );
    const k = i.quoted === 'month' ? 12 : 1;
    const rentable = i.area * (1 + i.load / 100);
    const schedule = [];
    let base = 0;
    let passThrough = 0;
    let first = 0;
    let last = 0;
    for (let y = 0; y < i.years; y++) {
      const rentRate =
        k *
        (i.escalation === 'percent' ? i.rent * (1 + i.escalate / 100) ** y : i.rent + i.stepUp * y);
      const opex = k * i.opex * (1 + i.opexGrowth / 100) ** y * rentable;
      const paid = 12 - Math.min(12, Math.max(0, i.free - 12 * y));
      const baseRent = (rentRate * rentable * paid) / 12;
      const charges = opex + i.other * 12;
      const monthly = (rentRate * rentable + charges) / 12;
      if (y === 0) first = monthly;
      last = monthly;
      base += baseRent;
      passThrough += opex;
      schedule.push({ year: y + 1, rentRate, baseRent, charges, cost: baseRent + charges });
    }
    const otherTotal = i.other * 12 * i.years;
    const total = base + passThrough + otherTotal + i.upfront;
    return {
      total,
      first,
      average: total / (i.years * 12),
      last,
      rentable,
      base,
      passThrough,
      otherTotal: otherTotal > 0 ? otherTotal : null,
      perRentable: total / i.years / rentable,
      perUsable: total / i.years / i.area,
      schedule,
    };
  },
  examples: [
    {
      title: 'Five-year office lease',
      inputs: {
        area: 4000,
        load: 15,
        rent: 32,
        opex: 12,
        free: 3,
        other: 400,
        upfront: 20000,
      },
      outputs: {
        total: 1081769.0879,
        first: 17266.6667,
        average: 18029.4848,
        last: 19383.5819,
        rentable: 4600,
        base: 744704.7912,
        passThrough: 293064.2967,
        otherTotal: 24000,
        perRentable: 47.0334,
        perUsable: 54.0885,
        schedule: [
          { cost: 170400 },
          { cost: 213272 },
          { cost: 219526.16 },
          { cost: 225967.94 },
          { cost: 232602.98 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'Flat rent on 10,000 ft² with 15% load',
      inputs: { area: 10000, load: 15, rent: 30, years: 3, escalate: 0 },
      outputs: { rentable: 11500, total: 1035000, first: 28750, perUsable: 34.5, otherTotal: null },
    },
    {
      title: 'Retail space with fixed rent steps',
      inputs: {
        area: 2500,
        rent: 24,
        years: 3,
        escalation: 'fixed',
        stepUp: 0.75,
        opex: 8,
        opexGrowth: 4,
        free: 2,
      },
      outputs: {
        total: 238057,
        base: 175625,
        passThrough: 62432,
        last: 7115.1667,
        schedule: [
          { rentRate: 24, cost: 70000 },
          { rentRate: 24.75, cost: 82675 },
          { rentRate: 25.5, cost: 85382 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Square meters quoted per month',
      inputs: {
        unit: 'sqm',
        area: 300,
        load: 10,
        quoted: 'month',
        rent: 35,
        years: 4,
        escalate: 4,
        opex: 6,
      },
      outputs: {
        total: 687962.8879,
        first: 13530,
        last: 15155.7787,
        rentable: 330,
        base: 588559.9104,
        perRentable: 521.184,
      },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { area: 1000, rent: 30, years: 1, free: 18 }, message: 'Free months' }],
});
