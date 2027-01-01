import { check, defineFormula, f } from 'formulast';
import { choices, G_PER_OZ, need } from '../_shared/common';

const TROY = 31.1034768;
const GRAMS = { g: 1, dwt: TROY / 20, ozt: TROY, oz: G_PER_OZ, kg: 1000, grain: TROY / 480 };
const byUnit = {
  weightUnit: {
    dwt: { unit: 'dwt' },
    ozt: { unit: 'ozt' },
    oz: { unit: 'oz' },
    kg: { unit: 'kg' },
    grain: { unit: 'gr' },
  },
};
const PER = { ozt: TROY, g: 1, kg: 1000 };

/** Share of pure metal. Karats are 24ths, except 24k, which is taken as 999 fine. */
const ALLOYS = {
  gold24: ['Gold 24k (999)', 0.999],
  gold9999: ['Gold bullion (999.9)', 0.9999],
  gold22: ['Gold 22k', 22 / 24],
  gold21: ['Gold 21k', 21 / 24],
  gold18: ['Gold 18k (750)', 18 / 24],
  gold14: ['Gold 14k', 14 / 24],
  gold10: ['Gold 10k', 10 / 24],
  gold9: ['Gold 9k (375)', 9 / 24],
  silver999: ['Fine silver (999)', 0.999],
  silver958: ['Britannia silver (958)', 0.958],
  silver925: ['Sterling silver (925)', 0.925],
  silver900: ['Coin silver (900)', 0.9],
  silver835: ['Silver 835', 0.835],
  silver800: ['Silver 800', 0.8],
  platinum9995: ['Platinum bullion (999.5)', 0.9995],
  platinum950: ['Platinum 950', 0.95],
  platinum900: ['Platinum 900', 0.9],
  platinum850: ['Platinum 850', 0.85],
} as const satisfies Record<string, readonly [string, number]>;

export default defineFormula({
  title: 'Precious metal value',
  summary: 'Works out the melt value of gold, silver, or platinum from a spot price you enter.',
  about:
    'Melt value is what the pure metal in an item is worth at the spot price. Karat gold counts as that many 24ths pure, so 14k is 58.33%; 24k counts as 999 fine. For a hallmark such as 585 or any other alloy, choose a custom fineness. Only the main precious metal is valued. Buyers of scrap usually pay less than melt value, while coins and fine jewelry can sell for more. One troy ounce is 31.1034768 g or 20 pennyweights.',
  tags: [
    'melt value',
    'scrap gold',
    'gold value',
    'silver value',
    'platinum',
    'karat',
    'sterling silver',
    'troy ounce',
    'how much is my gold worth',
  ],
  equation:
    'pure metal = (weight − non-metal weight) × fineness × quantity\nmelt value = pure metal × spot price per unit weight\n1 troy oz = 31.1034768 g = 20 dwt = 480 grains',
  sources: [
    {
      title: 'NIST, Precious Metals Conversion Information',
      url: 'https://www.nist.gov/system/files/documents/2017/05/09/Precious-Metals-Conversion-Information-march2015.pdf',
    },
    {
      title: 'Fineness of precious metals, Wikipedia',
      url: 'https://en.wikipedia.org/wiki/Fineness',
    },
  ],
  caution:
    'This is an estimate of metal content at the price you entered. It is not an appraisal or an offer. Actual payouts depend on assay results, buyer margins, and fees.',
  inputs: {
    alloy: f.choice({ label: 'Metal and purity', options: choices(ALLOYS, 'Custom fineness') }),
    fineness: f.optional(
      f.number({
        label: 'Fineness',
        unit: 'parts per 1000',
        min: 1,
        max: 1000,
        when: { alloy: 'custom' },
        help: 'For example 585 for a 585 hallmark.',
      }),
    ),
    weight: f.number({
      label: 'Weight of one item',
      unit: 'g',
      follows: byUnit,
      min: 0.001,
      max: 10000000,
    }),
    weightUnit: f.choice({
      label: 'Weight unit',
      default: 'g',
      options: {
        g: 'Grams',
        dwt: 'Pennyweights (dwt)',
        ozt: 'Troy ounces',
        oz: 'Ounces (ordinary)',
        kg: 'Kilograms',
        grain: 'Grains',
      },
    }),
    spot: f.money({
      label: 'Spot price',
      min: 0.01,
      max: 10000000,
      help: 'Current market price of the pure metal.',
    }),
    spotPer: f.choice({
      label: 'Spot price is per',
      default: 'ozt',
      options: { ozt: 'Troy ounce', g: 'Gram', kg: 'Kilogram' },
    }),
    payout: f.optional(
      f.percent({
        label: 'Buyer pays',
        min: 1,
        max: 200,
        help: 'Optional share of melt value a buyer offers.',
      }),
    ),
    quantity: f.integer({
      label: 'Number of items',
      min: 1,
      max: 100000,
      default: 1,
      advanced: true,
    }),
    deduction: f.number({
      label: 'Non-metal weight per item',
      unit: 'g',
      follows: byUnit,
      min: 0,
      max: 10000000,
      default: 0,
      advanced: true,
      help: 'Stones, springs, or filling, in the same unit as the weight.',
    }),
  },
  outputs: {
    value: f.money({ label: 'Melt value' }),
    offer: f.optional(f.money({ label: 'Buyer payout' })),
    each: f.optional(f.money({ label: 'Melt value per item' })),
    pureGrams: f.number({ label: 'Pure metal', unit: 'g' }),
    pureOunces: f.number({ label: 'Pure metal in troy ounces', unit: 'ozt' }),
    purity: f.percent({ label: 'Purity' }),
    perGram: f.money({ label: 'Value per gram of this alloy', decimals: 3 }),
    perDwt: f.money({ label: 'Value per pennyweight of this alloy' }),
  },
  compute: (i) => {
    const pure =
      i.alloy === 'custom'
        ? need(i.fineness, 'fineness', 'fineness in parts per 1000') / 1000
        : ALLOYS[i.alloy][1];
    check(
      i.deduction < i.weight,
      'The non-metal weight must be less than the item weight.',
      'deduction',
    );
    const perGram = i.spot / PER[i.spotPer];
    const one = (i.weight - i.deduction) * GRAMS[i.weightUnit] * pure;
    const grams = one * i.quantity;
    const value = grams * perGram;
    return {
      value,
      offer: i.payout === null ? null : (value * i.payout) / 100,
      each: i.quantity > 1 ? one * perGram : null,
      pureGrams: grams,
      pureOunces: grams / TROY,
      purity: pure * 100,
      perGram: perGram * pure,
      perDwt: perGram * pure * GRAMS.dwt,
    };
  },
  examples: [
    {
      title: '10 g of 14k gold',
      inputs: { alloy: 'gold14', weight: 10, spot: 4000, payout: 80 },
      outputs: { value: 750.184087, offer: 600.147269, pureGrams: 5.833333, perGram: 75.018409 },
      tolerance: 0.00001,
    },
    {
      title: '0.1 kg of sterling silver',
      inputs: { alloy: 'silver925', weight: 0.1, weightUnit: 'kg', spot: 50 },
      outputs: { value: 148.697203, pureOunces: 2.973944 },
      tolerance: 0.00001,
    },
    {
      title: '18k gold weighed in pennyweights',
      inputs: { alloy: 'gold18', weight: 6.85, weightUnit: 'dwt', spot: 1181.93 },
      outputs: { value: 303.608269, pureOunces: 0.256875 },
      tolerance: 0.00001,
    },
    {
      title: 'Two 1 ozt platinum coins',
      inputs: { alloy: 'platinum9995', weight: 1, weightUnit: 'ozt', spot: 1500, quantity: 2 },
      outputs: { value: 2998.5, each: 1499.25 },
    },
    {
      title: '585 gold ring, priced per gram',
      inputs: { alloy: 'custom', fineness: 585, weight: 22, deduction: 2, spot: 120, spotPer: 'g' },
      outputs: { value: 1404, pureGrams: 11.7, perGram: 70.2 },
    },
    {
      title: 'One ordinary ounce of fine silver',
      inputs: { alloy: 'silver999', weight: 1, weightUnit: 'oz', spot: 1600, spotPer: 'kg' },
      outputs: { value: 45.313878 },
      tolerance: 0.00001,
    },
    {
      title: '240 grains of 24k gold',
      inputs: { alloy: 'gold24', weight: 240, weightUnit: 'grain', spot: 4000 },
      outputs: { value: 1998 },
    },
  ],
  refusals: [
    { inputs: { alloy: 'custom', weight: 10, spot: 4000 }, message: 'fineness' },
    { inputs: { alloy: 'gold18', weight: 10, spot: 4000, deduction: 10 }, message: 'non-metal' },
  ],
});
