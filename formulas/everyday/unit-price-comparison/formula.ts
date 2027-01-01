import { check, defineFormula, f } from 'formulast';
import { nameOf } from '../_shared/common';

// [dimension, size in the base unit of that dimension]
const UNITS: Record<string, [string, number]> = {
  item: ['count', 1],
  dozen: ['count', 12],
  g: ['mass', 1],
  kg: ['mass', 1000],
  oz: ['mass', 28.349523125],
  lb: ['mass', 453.59237],
  ml: ['volume', 1],
  l: ['volume', 1000],
  floz: ['volume', 29.5735295625],
  cup: ['volume', 236.5882365],
  pt: ['volume', 473.176473],
  qt: ['volume', 946.352946],
  gal: ['volume', 3785.411784],
  m: ['length', 1],
  ft: ['length', 0.3048],
};
const LABELS: Record<string, string> = {
  item: 'items',
  dozen: 'dozen',
  g: 'g',
  kg: 'kg',
  oz: 'oz',
  lb: 'lb',
  ml: 'mL',
  l: 'L',
  floz: 'fl oz',
  cup: 'cups',
  pt: 'pints',
  qt: 'quarts',
  gal: 'gallons',
  m: 'm',
  ft: 'ft',
};

/** Grams and milliliters are priced per kilogram and liter unless asked for. */
const USUAL: Record<string, string> = { g: 'kg', ml: 'l' };

export default defineFormula({
  title: 'Unit price comparison',
  summary: 'Compares the unit price of several products and ranks them from cheapest to dearest.',
  about:
    'List each option with its price and size. Sizes can mix units of the same kind, such as ounces and pounds, and every price is restated in the unit you choose. By default that is the unit of the first product, except that grams and milliliters are priced per kilogram and per liter. For multipacks, enter the size of one pack and how many are in it. A lower unit price only saves money if you will use the larger amount.',
  tags: [
    'unit price',
    'price per ounce',
    'price comparison',
    'best value',
    'grocery',
    'shopping',
    'bulk',
    'cost per unit',
    'which is the better deal',
  ],
  equation: 'unit price = price ÷ (size × packs), with sizes in the same unit',
  inputs: {
    products: f.table({
      label: 'Products',
      min: 2,
      max: 20,
      columns: {
        name: f.text({ label: 'Product', maxLength: 60 }),
        price: f.money({ label: 'Price', min: 0, max: 1e7 }),
        size: f.number({ label: 'Size', min: 0.001, max: 1e7 }),
        unit: f.choice({ label: 'Unit', options: LABELS }),
        packs: f.integer({ label: 'Packs', min: 1, max: 10000 }),
      },
    }),
    per: f.optional(
      f.choice({
        label: 'Show price per',
        options: LABELS,
        help: 'Leave unset to use the first product’s unit, with g and mL priced per kg and L.',
      }),
    ),
  },
  outputs: {
    best: f.text({ label: 'Best deal' }),
    bestPrice: f.money({ label: 'Lowest unit price', decimals: 3 }),
    pricedPer: f.text({ label: 'Priced per' }),
    saving: f.percent({ label: 'Saving against the dearest', decimals: 1 }),
    ranking: f.table({
      label: 'Ranked by unit price',
      columns: {
        name: f.text({ label: 'Product' }),
        unitPrice: f.money({ label: 'Unit price', decimals: 3 }),
        extra: f.percent({ label: 'More than best', decimals: 1 }),
      },
    }),
  },
  compute: ({ products, per }) => {
    const first = products[0].unit;
    const target = per ?? USUAL[first] ?? first;
    const [kind, scale] = UNITS[target];
    const rows = products.map((p, i) => {
      const [k, s] = UNITS[p.unit];
      check(
        k === kind,
        `Row ${i + 1} is measured by ${k}, but prices are per ${LABELS[target]}. Compare products measured the same way.`,
        'products',
      );
      return {
        name: nameOf(p.name, i, 'Product'),
        unitPrice: p.price / ((p.size * p.packs * s) / scale),
        i,
      };
    });
    rows.sort((a, b) => a.unitPrice - b.unitPrice || a.i - b.i);
    const low = rows[0].unitPrice;
    const high = rows[rows.length - 1].unitPrice;
    return {
      best: rows[0].name,
      bestPrice: low,
      pricedPer:
        target === 'item'
          ? 'item'
          : `1 ${LABELS[target].replace(/(cup|pint|quart|gallon)s/, '$1')}`,
      saving: high > 0 ? (1 - low / high) * 100 : 0,
      ranking: rows.map((r) => ({
        name: r.name,
        unitPrice: r.unitPrice,
        extra: low > 0 ? (r.unitPrice / low - 1) * 100 : 0,
      })),
    };
  },
  examples: [
    {
      title: 'Cereal boxes',
      inputs: {
        products: [
          { name: 'Regular box', price: 4.5, size: 12, unit: 'oz', packs: 1 },
          { name: 'Family box', price: 6, size: 20, unit: 'oz', packs: 1 },
          { name: 'Twin pack', price: 8.4, size: 12, unit: 'oz', packs: 2 },
        ],
      },
      outputs: {
        best: 'Family box',
        bestPrice: 0.3,
        saving: 20,
        pricedPer: '1 oz',
        ranking: [
          { unitPrice: 0.3 },
          { name: 'Twin pack', unitPrice: 0.35 },
          { unitPrice: 0.375, extra: 25 },
        ],
      },
    },
    {
      title: 'Mixed units',
      inputs: {
        per: 'kg',
        products: [
          { name: 'Bag', price: 3, size: 500, unit: 'g', packs: 1 },
          { name: 'Sack', price: 10, size: 5, unit: 'lb', packs: 1 },
        ],
      },
      outputs: { best: 'Sack', bestPrice: 4.409245, ranking: [{}, { unitPrice: 6 }] },
    },
    {
      title: 'Milliliters priced per liter',
      inputs: {
        products: [
          { name: 'Case A', price: 4.5, size: 500, unit: 'ml', packs: 24 },
          { name: 'Case B', price: 5, size: 500, unit: 'ml', packs: 24 },
        ],
      },
      outputs: {
        pricedPer: '1 L',
        bestPrice: 0.375,
        ranking: [{ unitPrice: 0.375 }, { unitPrice: 0.4166667 }],
      },
    },
    {
      title: 'Grams priced per kilogram',
      inputs: {
        products: [
          { name: 'Small bag', price: 1.1, size: 500, unit: 'g', packs: 1 },
          { name: 'Large bag', price: 2.19, size: 1000, unit: 'g', packs: 1 },
        ],
      },
      outputs: {
        best: 'Large bag',
        pricedPer: '1 kg',
        ranking: [{ unitPrice: 2.19 }, { unitPrice: 2.2 }],
      },
    },
    {
      title: 'Drinks by the gallon',
      inputs: {
        per: 'gal',
        products: [
          { name: 'Six-pack', price: 6, size: 16, unit: 'floz', packs: 6 },
          { name: 'Jug', price: 5, size: 2, unit: 'qt', packs: 1 },
        ],
      },
      outputs: { best: 'Six-pack', bestPrice: 8, pricedPer: '1 gallon' },
    },
  ],
  refusals: [
    {
      inputs: {
        products: [
          { name: 'A', price: 1, size: 1, unit: 'kg', packs: 1 },
          { name: 'B', price: 1, size: 1, unit: 'l', packs: 1 },
        ],
      },
      message: 'measured the same way',
    },
  ],
});
