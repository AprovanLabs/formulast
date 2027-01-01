import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Feed dry matter',
  summary:
    'Converts feed amounts, prices, and nutrient levels between as-fed and dry matter terms.',
  about:
    'Water in feed adds weight and nothing else, so rations and prices are compared on a dry matter basis. Enter an amount either way and get the other. Any weight unit works, from pounds to tonnes, as long as the price is for that same unit. Lab reports usually give protein and other nutrients on a dry matter basis; this converts one to as-fed and prices the nutrient itself. Hay is typically 85 to 90% dry matter and corn silage 30 to 40%.',
  tags: [
    'dry matter',
    'as fed',
    'feed',
    'silage',
    'hay',
    'forage',
    'cost per ton of dry matter',
    'crude protein',
  ],
  equation:
    'dry matter = as-fed amount × dry matter share\ndry matter price = as-fed price ÷ dry matter share\nas-fed nutrient = dry matter nutrient × dry matter share',
  sources: [
    {
      title:
        'Utah State University Extension: Buying and Selling Corn Silage or Other High Moisture Feeds',
      url: 'https://extension.usu.edu/crops/research/buying-and-selling-corn-silage',
    },
    {
      title: 'University of Kentucky ID-275: Practical Corn Silage Harvest and Storage Guide',
      url: 'https://www2.ca.uky.edu/agc/pubs/ID/ID275/ID275.pdf',
    },
  ],
  inputs: {
    basis: f.choice({
      label: 'Amount entered is',
      default: 'asFed',
      options: { asFed: 'As fed', dry: 'Dry matter' },
    }),
    amount: f.number({
      label: 'Amount',
      min: 0.01,
      max: 1e9,
      help: 'In any weight unit. Results use the same unit.',
    }),
    dry: f.percent({
      label: 'Dry matter content',
      min: 5,
      max: 100,
      help: '100 minus the moisture percentage.',
    }),
    price: f.optional(
      f.money({
        label: 'As-fed price per unit',
        min: 0,
        max: 1e6,
        help: 'For the same unit as the amount, such as per ton.',
      }),
    ),
    nutrient: f.optional(
      f.percent({
        label: 'Nutrient on a dry matter basis',
        min: 0.1,
        max: 100,
        help: 'Optional, such as crude protein from a feed test.',
      }),
    ),
  },
  headline: { basis: { dry: 'asFedOut' } },
  outputs: {
    dryOut: f.number({ label: 'Dry matter amount', decimals: 2 }),
    asFedOut: f.number({ label: 'As-fed amount', decimals: 2 }),
    water: f.number({ label: 'Water in the feed', decimals: 2 }),
    moisture: f.percent({ label: 'Moisture content', decimals: 1 }),
    dryPrice: f.optional(f.money({ label: 'Price per unit of dry matter' })),
    totalCost: f.optional(f.money({ label: 'Total cost' })),
    asFedNutrient: f.optional(f.percent({ label: 'Nutrient on an as-fed basis', decimals: 2 })),
    nutrientAmount: f.optional(f.number({ label: 'Amount of nutrient', decimals: 2 })),
    nutrientPrice: f.optional(f.money({ label: 'Price per unit of nutrient' })),
  },
  compute: ({ basis, amount, dry, price, nutrient }) => {
    const d = dry / 100;
    const asFedOut = basis === 'asFed' ? amount : amount / d;
    const dryOut = basis === 'asFed' ? amount * d : amount;
    const n = nutrient === null ? null : nutrient / 100;
    return {
      dryOut,
      asFedOut,
      water: asFedOut - dryOut,
      moisture: 100 - dry,
      dryPrice: price === null ? null : price / d,
      totalCost: price === null ? null : price * asFedOut,
      asFedNutrient: nutrient === null ? null : nutrient * d,
      nutrientAmount: n === null ? null : dryOut * n,
      nutrientPrice: price === null || n === null ? null : price / d / n,
    };
  },
  examples: [
    {
      title: 'Corn silage at 35% dry matter',
      inputs: { amount: 20, dry: 35, price: 55, nutrient: 8 },
      outputs: {
        dryOut: 7,
        water: 13,
        moisture: 65,
        dryPrice: 157.142857,
        asFedNutrient: 2.8,
        nutrientAmount: 0.56,
      },
    },
    {
      title: 'Silage priced at 33% dry matter',
      inputs: { amount: 100, dry: 33, price: 55 },
      outputs: { dryPrice: 166.67, totalCost: 5500 },
      tolerance: 0.005,
    },
    {
      title: 'As-fed hay for a dry matter need',
      inputs: { basis: 'dry', amount: 27, dry: 90, price: 0.09, nutrient: 12 },
      outputs: { asFedOut: 30, dryPrice: 0.1, asFedNutrient: 10.8, nutrientPrice: 0.8333333333 },
    },
    {
      title: 'Grass hay protein cost',
      inputs: { amount: 10, dry: 90, price: 90, nutrient: 5.5 },
      outputs: { dryPrice: 100, nutrientPrice: 1818.18 },
      tolerance: 0.005,
    },
  ],
});
