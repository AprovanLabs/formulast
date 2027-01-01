import { defineFormula, f } from 'formulast';
import { amount, extra, money, num, pct } from '../_shared/common';

const ML = 29.5735295625;
const GAL = 128 * ML;
const SIZE = {
  b750: 750,
  b1000: 1000,
  b1750: 1750,
  b375: 375,
  sixth: (5 + 1 / 6) * GAL,
  quarter: 7.75 * GAL,
  keg: 15.5 * GAL,
};

export default defineFormula({
  title: 'Pour cost',
  summary:
    'Works out the cost of one drink, the pours in a bottle or keg, and pour cost as a percentage of the price.',
  about:
    'Divide what a bottle or keg costs by the number of pours it yields. A spillage allowance covers overpouring, foam, and breakage, and mixers and garnish are added per drink. Pour cost percentage is that cost over the menu price. Many bars target roughly 18 to 24%, lower for spirits and higher for wine. The suggested price is what hits your target. For a cocktail with several spirits, enter the base spirit here and fold the others into the extras.',
  tags: [
    'liquor cost',
    'beverage cost',
    'cost per drink',
    'pours per bottle',
    'bar pricing',
    'keg yield',
    'restaurant',
    'how much to charge for a drink',
  ],
  equation:
    'pours = container volume × (1 − spillage) ÷ pour size\ncost per drink = container cost ÷ pours + extras\npour cost % = cost per drink ÷ price\nsuggested price = cost per drink ÷ target %',
  inputs: {
    container: f.choice({
      label: 'Container',
      options: {
        b750: '750 ml bottle',
        b1000: '1 liter bottle',
        b1750: '1.75 liter bottle',
        b375: '375 ml bottle',
        sixth: 'Sixth-barrel keg (5.17 gal)',
        quarter: 'Quarter-barrel keg (7.75 gal)',
        keg: 'Half-barrel keg (15.5 gal)',
        custom: 'Other size',
      },
      default: 'b750',
    }),
    customMl: f.number({
      label: 'Container volume',
      unit: 'ml',
      min: 10,
      max: 200000,
      default: 500,
      when: { container: 'custom' },
    }),
    cost: amount('Container cost', { min: 0.01, max: 1e6 }),
    pour: f.number({
      label: 'Pour size',
      unit: 'fl oz',
      min: 0.25,
      max: 128,
      step: 0.25,
      default: 1.5,
      follows: {
        container: { sixth: { default: 16 }, quarter: { default: 16 }, keg: { default: 16 } },
      },
    }),
    price: amount('Menu price', { min: 0.01, max: 1e5 }),
    extras: extra('Mixers and garnish per drink', { max: 1e4 }),
    spillage: f.percent({ label: 'Spillage allowance', min: 0, max: 50, default: 0 }),
    target: f.percent({ label: 'Target pour cost', min: 1, max: 100, default: 20 }),
  },
  outputs: {
    pourCost: pct('Pour cost'),
    perDrink: money('Cost per drink'),
    pours: num('Pours per container', 1),
    perOunce: money('Cost per fluid ounce'),
    profit: money('Gross profit per drink'),
    revenue: money('Revenue per container'),
    suggested: money('Price at target pour cost'),
  },
  compute: ({ container, customMl, cost, pour, price, extras, spillage, target }) => {
    const ml = container === 'custom' ? customMl : SIZE[container];
    const ounces = (ml / ML) * (1 - spillage / 100);
    const pours = ounces / pour;
    const perDrink = cost / pours + extras;
    return {
      pourCost: (perDrink / price) * 100,
      perDrink,
      pours,
      perOunce: cost / ounces,
      profit: price - perDrink,
      revenue: pours * price,
      suggested: perDrink / (target / 100),
    };
  },
  examples: [
    {
      title: 'Vodka soda from a 1 liter bottle',
      inputs: { container: 'b1000', cost: 24, pour: 1.5, price: 9, extras: 0.4 },
      outputs: { pours: 22.542682, perDrink: 1.464647, pourCost: 16.273856, profit: 7.535353 },
      tolerance: 1e-4,
    },
    {
      title: 'Glass of wine',
      inputs: { cost: 15, pour: 5, price: 12, target: 25 },
      outputs: { pours: 5.072103, perDrink: 2.957353, pourCost: 24.644608, suggested: 11.829412 },
      tolerance: 1e-4,
    },
    {
      title: 'Half-barrel keg with 10% loss',
      inputs: { container: 'keg', cost: 180, pour: 16, price: 7, spillage: 10 },
      outputs: { pours: 111.6, perDrink: 1.612903, pourCost: 23.041475 },
      tolerance: 1e-4,
    },
    {
      title: 'Custom 500 ml bottle',
      inputs: { container: 'custom', customMl: 500, cost: 10, pour: 2, price: 6 },
      outputs: { perDrink: 1.182941, pourCost: 19.715686 },
      tolerance: 1e-4,
    },
  ],
});
