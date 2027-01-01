import { defineFormula, f } from 'formulast';
import { amount, extra, INVEST, money, pct } from '../_shared/money';

export default defineFormula({
  title: 'Gross rent multiplier',
  summary: 'Divides a property’s price by its yearly rent for a quick comparison between rentals.',
  about:
    'The gross rent multiplier says how many years of full rent equal the purchase price. Lower is cheaper. It is fast because it needs only two numbers, but it ignores vacancy, expenses, and financing, so use it to screen similar properties and follow up with net income. The one percent rule is a related screen that looks for monthly rent of at least 1% of the price.',
  tags: [
    'gross rent multiplier',
    'grm',
    'gim',
    '1% rule',
    'one percent rule',
    'price to rent',
    'rental property',
    'gross yield',
    'what is this rentals grm',
  ],
  equation:
    'GRM = price ÷ annual gross rent\ngross yield = annual gross rent ÷ price\nrent-to-price = monthly rent ÷ price',
  caution: INVEST,
  inputs: {
    price: amount('Purchase price'),
    rent: amount('Monthly rent', { max: 1e9 }),
    other: extra('Other monthly income', { max: 1e9, help: 'Parking, laundry, or storage.' }),
    marketGrm: f.optional(
      f.number({
        label: 'Typical GRM nearby',
        min: 1,
        max: 100,
        step: 0.5,
        help: 'Optional. Values the property at the local multiple.',
      }),
    ),
  },
  outputs: {
    grm: f.number({ label: 'Gross rent multiplier', unit: '×', decimals: 2 }),
    annual: money('Gross annual income'),
    grossYield: pct('Gross rental yield'),
    ratio: pct('Monthly rent as a share of price'),
    onePercent: f.boolean({ label: 'Meets the 1% rule' }),
    onePercentPrice: money('Highest price meeting the 1% rule'),
    implied: f.optional(money('Value at the local GRM')),
  },
  compute: ({ price, rent, other, marketGrm }) => {
    const monthly = rent + other;
    const annual = monthly * 12;
    return {
      grm: price / annual,
      annual,
      grossYield: (annual / price) * 100,
      ratio: (monthly / price) * 100,
      onePercent: monthly * 100 >= price,
      onePercentPrice: monthly * 100,
      implied: marketGrm === null ? null : annual * marketGrm,
    };
  },
  examples: [
    {
      title: 'Single-family rental',
      inputs: { price: 300000, rent: 2500, marketGrm: 11 },
      outputs: {
        grm: 10,
        annual: 30000,
        grossYield: 10,
        onePercent: false,
        onePercentPrice: 250000,
        implied: 330000,
      },
    },
    {
      title: 'Fourplex with laundry income',
      inputs: { price: 400000, rent: 4800, other: 200 },
      outputs: { annual: 60000, grossYield: 15, ratio: 1.25, onePercent: true, implied: null },
    },
  ],
});
