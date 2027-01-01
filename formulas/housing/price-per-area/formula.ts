import { defineFormula, f } from 'formulast';
import { amount, money, pct } from '../_shared/money';

/** Square meters in each unit. */
const M2 = { sqft: 0.09290304, sqm: 1, acre: 4046.8564224, hectare: 10000 };

const per = (prefix: string) => ({
  unit: {
    sqft: { label: `${prefix} per square foot` },
    sqm: { label: `${prefix} per square meter` },
    acre: { label: `${prefix} per acre` },
    hectare: { label: `${prefix} per hectare` },
  },
});

export default defineFormula({
  title: 'Price per square foot',
  summary:
    'Works out a property’s price per unit of floor or land area and checks it against a benchmark.',
  about:
    'Price per square foot or square meter is a quick way to compare homes of different sizes. Enter a benchmark from recent nearby sales to see what this property would cost at that rate. Compare like with like: listings differ on whether basements, garages, and shared walls count, and smaller homes in the same area tend to cost more per unit of space.',
  tags: [
    'price per square foot',
    'price per sq ft',
    'price per square meter',
    'price per acre',
    'cost per square foot',
    'comps',
    'real estate',
    'what is price per square foot',
  ],
  equation:
    'price per area = price ÷ area\n1 ft² = 0.09290304 m², 1 acre = 43,560 ft², 1 hectare = 10,000 m²',
  sources: [
    {
      title: 'NIST, Unit Conversion',
      url: 'https://www.nist.gov/pml/owm/metric-si/unit-conversion',
    },
  ],
  inputs: {
    price: amount('Price'),
    unit: f.choice({
      label: 'Area unit',
      default: 'sqft',
      options: { sqft: 'Square feet', sqm: 'Square meters', acre: 'Acres', hectare: 'Hectares' },
    }),
    area: f.number({
      label: 'Area',
      unit: 'sq ft',
      min: 0.01,
      max: 1e9,
      follows: {
        unit: {
          sqm: { unit: 'm²' },
          acre: { unit: 'acres' },
          hectare: { unit: 'hectares' },
        },
      },
    }),
    benchmark: f.optional(
      f.money({
        label: 'Benchmark price per unit',
        min: 0.01,
        max: 1e10,
        help: 'Optional. A typical price from recent nearby sales.',
        follows: per('Benchmark price'),
      }),
    ),
  },
  outputs: {
    perUnit: f.money({ label: 'Price per unit of area', follows: per('Price') }),
    perSqft: money('Per square foot'),
    perSqm: money('Per square meter'),
    perAcre: money('Per acre'),
    perHectare: money('Per hectare'),
    atBenchmark: f.optional(money('Price at the benchmark')),
    versus: f.optional(pct('Above or below the benchmark', 1)),
  },
  compute: ({ price, area, unit, benchmark }) => {
    const m2 = area * M2[unit];
    const per = (u: keyof typeof M2) => (u === unit ? price / area : (price / m2) * M2[u]);
    const atBenchmark = benchmark === null ? null : benchmark * area;
    return {
      perUnit: price / area,
      perSqft: per('sqft'),
      perSqm: per('sqm'),
      perAcre: per('acre'),
      perHectare: per('hectare'),
      atBenchmark,
      versus: atBenchmark === null ? null : (price / atBenchmark - 1) * 100,
    };
  },
  examples: [
    {
      title: 'House against nearby sales',
      inputs: { price: 450000, area: 1800, benchmark: 240 },
      outputs: { perUnit: 250, perSqm: 2690.9776, atBenchmark: 432000, versus: 4.1667 },
      tolerance: 0.001,
    },
    {
      title: 'Apartment in square meters',
      inputs: { price: 600000, area: 80, unit: 'sqm' },
      outputs: { perUnit: 7500, perSqft: 696.7728, perHectare: 75000000, atBenchmark: null },
      tolerance: 0.001,
    },
    {
      title: 'Two acres of land',
      inputs: { price: 87120, area: 2, unit: 'acre' },
      outputs: { perAcre: 43560, perSqft: 1 },
    },
    {
      title: 'Farmland in hectares',
      inputs: { price: 500000, area: 20, unit: 'hectare' },
      outputs: { perUnit: 25000, perSqm: 2.5 },
    },
  ],
});
