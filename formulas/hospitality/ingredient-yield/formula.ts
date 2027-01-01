import { check, defineFormula, f } from 'formulast';
import { amount, money, pct } from '../_shared/common';

const follows = { unit: { kg: { unit: 'kg' }, oz: { unit: 'oz' }, g: { unit: 'g' } } };
const qty = (label: string) => ({ label, unit: 'lb', min: 0.001, max: 1e7, follows });
const out = (label: string) => f.optional(f.number({ label, unit: 'lb', decimals: 2, follows }));

export default defineFormula({
  title: 'Ingredient yield',
  summary:
    'Finds the usable share of an ingredient after trimming or cooking and what the usable part really costs.',
  about:
    'Weigh an ingredient as purchased and again after trimming, peeling, or cooking. The yield is the usable weight over the purchased weight, and dividing the purchase price by the yield gives the edible portion cost. If you already know the yield, enter it directly. Add the amount a recipe needs to see how much to buy and what it costs. Any value recovered from trim, such as bones for stock, can be credited against the cost. Yields vary with supplier, season, and the person doing the cutting, so test your own.',
  tags: [
    'yield percentage',
    'edible portion cost',
    'as purchased',
    'butcher yield test',
    'trim loss',
    'food cost',
    'restaurant',
  ],
  equation:
    'yield = usable weight ÷ purchased weight\nusable cost = (purchase cost − trim credit) ÷ yield\namount to buy = usable amount needed ÷ yield',
  sources: [
    {
      title: 'BCcampus, Basic Kitchen and Food Service Management: Yield Testing',
      url: 'https://opentextbc.ca/basickitchenandfoodservicemanagement/chapter/yield-testing/',
    },
  ],
  inputs: {
    unit: f.choice({
      label: 'Unit',
      options: { lb: 'Pounds', kg: 'Kilograms', oz: 'Ounces', g: 'Grams' },
      default: 'lb',
    }),
    price: amount('Purchase price per unit', { min: 0.0001, max: 1e6 }),
    method: f.choice({
      label: 'Yield from',
      options: { test: 'A yield test', known: 'A known percentage' },
      default: 'test',
    }),
    bought: f.optional(f.number({ ...qty('Weight as purchased'), when: { method: 'test' } })),
    usable: f.optional(f.number({ ...qty('Usable weight'), when: { method: 'test' } })),
    credit: amount('Value of trim from the test', {
      max: 1e9,
      default: 0,
      when: { method: 'test' },
    }),
    known: f.percent({ label: 'Yield', min: 1, max: 1000, default: 80, when: { method: 'known' } }),
    needed: f.optional(f.number(qty('Usable amount needed'))),
  },
  outputs: {
    cost: money('Cost per usable unit'),
    yieldPct: pct('Yield', 2),
    loss: f.optional(pct('Loss', 2)),
    waste: out('Weight lost in the test'),
    toBuy: out('Amount to buy'),
    spend: f.optional(money('Cost of the amount needed')),
    factor: f.number({ label: 'Cost factor', decimals: 3, help: 'Usable cost ÷ purchase price.' }),
  },
  compute: ({ price, method, bought, usable, credit, known, needed }) => {
    let y = known / 100;
    let net = price;
    let waste: number | null = null;
    if (method === 'test') {
      check(bought !== null, 'Enter the weight as purchased.', 'bought');
      check(usable !== null, 'Enter the usable weight.', 'usable');
      y = usable / bought;
      check(y >= 0.01 && y <= 10, 'Yield must be between 1% and 1,000%.', 'usable');
      const paid = price * bought;
      check(
        credit < paid,
        'The trim credit must be less than the cost of the test batch.',
        'credit',
      );
      net = (paid - credit) / bought;
      waste = usable < bought ? bought - usable : null;
    }
    const cost = net / y;
    return {
      cost,
      yieldPct: y * 100,
      loss: y <= 1 ? (1 - y) * 100 : null,
      waste,
      toBuy: needed === null ? null : needed / y,
      spend: needed === null ? null : needed * cost,
      factor: cost / price,
    };
  },
  examples: [
    {
      title: 'Whole salmon fillet test',
      inputs: { unit: 'kg', price: 5, bought: 7.75, usable: 5, needed: 12 },
      outputs: { cost: 7.75, yieldPct: 64.516129, waste: 2.75, toBuy: 18.6, spend: 93 },
    },
    {
      title: 'Known yield of 87%',
      inputs: { price: 3.49, method: 'known', known: 87 },
      outputs: { cost: 4.011494 },
    },
    {
      title: 'Known yield of 52%',
      inputs: { price: 2.75, method: 'known', known: 52, needed: 13 },
      outputs: { cost: 5.288462, toBuy: 25, spend: 68.75 },
    },
    {
      title: 'Tenderloin with trim credit',
      inputs: { price: 12, bought: 10, usable: 7, credit: 15 },
      outputs: { cost: 15, yieldPct: 70, loss: 30, factor: 1.25 },
    },
  ],
  refusals: [{ inputs: { price: 4 }, message: 'as purchased' }],
});
