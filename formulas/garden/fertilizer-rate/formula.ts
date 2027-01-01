import { check, defineFormula, f } from 'formulast';
import { KG_PER_LB, qty, unitOf, unitSystem, up } from '../_shared/units';

export default defineFormula({
  title: 'Fertilizer rate',
  summary:
    'Turns a target nitrogen rate and a fertilizer’s N-P-K numbers into the weight of product to spread.',
  about:
    'The three numbers on a fertilizer bag are the percentages by weight of nitrogen (N), phosphate (P₂O₅), and potash (K₂O). Lawns and gardens are usually fed by nitrogen, so the product needed is the nitrogen wanted divided by its share in the bag. A common lawn feeding is 0.5–1 lb of nitrogen per 1,000 ft², roughly 250–500 g per 100 m². You can also work back from a fixed amount of product to see what it delivers. Follow a soil test where you have one.',
  tags: [
    'npk',
    'n-p-k',
    'fertiliser',
    'nitrogen',
    'lawn care',
    'application rate',
    'garden',
    'phosphate',
    'potash',
    'how much fertilizer to apply',
  ],
  equation:
    'product = nitrogen wanted ÷ (N% ÷ 100)\nnitrogen wanted = area × rate ÷ (100 m² or 1,000 ft²)\nnutrient supplied = product × nutrient % ÷ 100',
  sources: [
    {
      title:
        'Penn State Extension, Turfgrass Fertilization: A Basic Guide for Professional Turfgrass Managers',
    },
  ],
  inputs: {
    units: unitSystem('m², kg', 'ft², lb'),
    area: f.number({ label: 'Area', ...unitOf('m²', 'ft²'), min: 0.1, max: 1e8 }),
    n: f.percent({ label: 'Nitrogen (N)', min: 0, max: 100 }),
    p: f.percent({ label: 'Phosphate (P)', min: 0, max: 100 }),
    k: f.percent({ label: 'Potash (K)', min: 0, max: 100 }),
    rate: f.optional(
      f.number({
        label: 'Nitrogen wanted',
        min: 0.001,
        max: 10000,
        ...unitOf('g/100 m²', 'lb/1,000 ft²'),
      }),
    ),
    product: f.optional(
      f.number({
        label: 'Product to spread',
        min: 0.001,
        max: 1e7,
        ...unitOf('kg', 'lb'),
      }),
    ),
    bagSize: f.optional(
      f.number({
        label: 'Bag size',
        min: 0.1,
        max: 100000,
        advanced: true,
        ...unitOf('kg', 'lb'),
      }),
    ),
  },
  outputs: {
    productKg: f.number({
      label: 'Fertilizer to spread',
      unit: 'kg',
      decimals: 2,
      follows: { units: { imperial: { label: 'Fertilizer in kg' } } },
    }),
    productLb: f.number({
      label: 'Fertilizer in lb',
      unit: 'lb',
      decimals: 2,
      follows: { units: { imperial: { label: 'Fertilizer to spread' } } },
    }),
    nitrogenRate: f.text({ label: 'Nitrogen rate' }),
    bags: f.optional(f.integer({ label: 'Bags needed' })),
    nutrients: f.table({
      label: 'Nutrients supplied',
      columns: {
        nutrient: f.text({ label: 'Nutrient' }),
        total: f.text({ label: 'Total' }),
        perArea: f.text({ label: 'Rate' }),
      },
    }),
    solved: f.text({ label: 'Solved for', help: 'The name of the output worked out.' }),
  },
  headline: 'solved',
  solve: { inputs: ['rate', 'product'], count: 1 },
  compute: ({ units, area, n, p, k, rate, product, bagSize }) => {
    check(
      n + p + k <= 100 && n + p + k > 0,
      'The N, P, and K percentages should add up to between 0 and 100.',
      'n',
    );
    check(
      (rate === null) !== (product === null),
      'Fill in either the nitrogen wanted or the product you will spread.',
      'rate',
    );
    check(
      rate === null || n > 0,
      'This fertilizer has no nitrogen. Enter the amount of product instead.',
      'n',
    );
    const metric = units === 'metric';
    const blocks = area / (metric ? 100 : 1000);
    const perBlock = metric ? 1000 : 1; // rate units per product unit
    const w = metric ? 'kg' : 'lb';
    const amount = product ?? (rate! * blocks) / perBlock / (n / 100);
    const kg = metric ? amount : amount * KG_PER_LB;
    const rateText = (v: number) =>
      qty((v / blocks) * perBlock, metric ? 'g/100 m²' : 'lb/1,000 ft²', metric ? 0 : 2);
    const row = (nutrient: string, pct: number) => {
      const v = (amount * pct) / 100;
      return {
        nutrient,
        total: metric && v < 1 ? qty(v * 1000, 'g', 0) : qty(v, w, 2),
        perArea: rateText(v),
      };
    };
    return {
      solved: rate === null ? 'nitrogenRate' : metric ? 'productKg' : 'productLb',
      productKg: kg,
      productLb: kg / KG_PER_LB,
      nitrogenRate: rateText((amount * n) / 100),
      bags: bagSize === null ? null : up(amount / bagSize),
      nutrients: [row('Nitrogen (N)', n), row('Phosphate (P₂O₅)', p), row('Potash (K₂O)', k)],
    };
  },
  examples: [
    {
      title: 'Feeding a 200 m² lawn',
      inputs: { area: 200, n: 10, p: 5, k: 5, rate: 500, bagSize: 5 },
      outputs: {
        solved: 'productKg',
        productKg: 10,
        productLb: 22.0462,
        bags: 2,
        nutrients: [
          { total: '1 kg', perArea: '500 g/100 m²' },
          { total: '500 g' },
          { perArea: '250 g/100 m²' },
        ],
      },
      tolerance: 0.0001,
    },
    {
      title: '1 lb nitrogen per 1,000 ft²',
      inputs: { units: 'imperial', area: 5000, n: 20, p: 5, k: 10, rate: 1 },
      outputs: {
        solved: 'productLb',
        productLb: 25,
        nutrients: [{ total: '5 lb' }, { total: '1.25 lb' }, { total: '2.5 lb' }],
      },
    },
    {
      title: 'What one 40 lb bag delivers',
      inputs: { units: 'imperial', area: 10000, n: 24, p: 0, k: 6, product: 40 },
      outputs: {
        solved: 'nitrogenRate',
        nitrogenRate: '0.96 lb/1,000 ft²',
        nutrients: [{ total: '9.6 lb' }, { total: '0 lb' }, { perArea: '0.24 lb/1,000 ft²' }],
      },
    },
  ],
  refusals: [
    { inputs: { area: 100, n: 0, p: 46, k: 0, rate: 400 }, message: 'no nitrogen' },
    { inputs: { area: 100, n: 10, p: 10, k: 10 }, message: 'either' },
  ],
});
