import { check, defineFormula, f, sum } from 'formulast';

export default defineFormula({
  title: 'Baker’s percentage',
  summary:
    'Turns baker’s percentages into weights for a batch of dough, or weights into percentages.',
  about:
    'Bakers state every ingredient as a percentage of the total flour weight, so flour is always 100% and the percentages add up to more than that. Give either the flour you have or the total dough you want, and each ingredient is scaled to fit. If you enter weights instead, you get the percentages back, which makes recipes of different sizes easy to compare. Several flours together make up the 100%.',
  tags: [
    'bakers percentage',
    'bakers math',
    'bread',
    'baking',
    'dough',
    'hydration',
    'formula',
    'flour',
    'how much of each ingredient',
  ],
  equation:
    'ingredient weight = total flour × percentage ÷ 100\ntotal flour = dough weight ÷ (sum of percentages ÷ 100)\npercentage = ingredient weight ÷ total flour × 100',
  inputs: {
    given: f.choice({
      label: 'Amounts below are',
      default: 'percent',
      options: { percent: 'Baker’s percentages', weight: 'Weights' },
    }),
    ingredients: f.table({
      label: 'Ingredients',
      min: 1,
      max: 40,
      columns: {
        name: f.text({ label: 'Ingredient', maxLength: 60 }),
        amount: f.number({
          label: 'Baker’s %',
          min: 0,
          max: 1e6,
          follows: { given: { weight: { label: 'Weight', unit: 'g' } } },
        }),
        flour: f.boolean({ label: 'Flour?', default: false }),
      },
    }),
    basis: f.choice({
      label: 'Size the batch by',
      default: 'dough',
      options: {
        dough: 'Total dough weight',
        flour: 'Total flour weight',
        asIs: 'Keep the weights given',
      },
    }),
    batch: f.number({
      label: 'Dough weight',
      unit: 'g',
      min: 1,
      max: 1e6,
      default: 1000,
      when: { basis: ['dough', 'flour'] },
      follows: { basis: { flour: { label: 'Flour weight' } } },
    }),
  },
  outputs: {
    total: f.number({ label: 'Total dough', unit: 'g', decimals: 0 }),
    flourTotal: f.number({ label: 'Total flour', unit: 'g', decimals: 0 }),
    percentTotal: f.percent({ label: 'Sum of percentages', decimals: 1 }),
    recipe: f.table({
      label: 'Recipe',
      columns: {
        name: f.text({ label: 'Ingredient' }),
        percent: f.percent({ label: 'Baker’s %', decimals: 1 }),
        grams: f.number({ label: 'Weight', unit: 'g', decimals: 1 }),
      },
    }),
  },
  compute: ({ given, ingredients, basis, batch }) => {
    const flour = sum(ingredients.filter((i) => i.flour).map((i) => i.amount));
    check(flour > 0, 'Mark at least one ingredient with an amount as flour.', 'ingredients');
    check(
      basis !== 'asIs' || given === 'weight',
      'To keep the weights given, enter amounts as weights.',
      'basis',
    );
    const all = sum(ingredients.map((i) => i.amount));
    const k = basis === 'asIs' ? 1 : basis === 'flour' ? batch / flour : batch / all;
    return {
      total: all * k,
      flourTotal: flour * k,
      percentTotal: (all / flour) * 100,
      recipe: ingredients.map((i) => ({
        name: i.name,
        percent: (i.amount / flour) * 100,
        grams: i.amount * k,
      })),
    };
  },
  examples: [
    {
      title: 'One kilo of dough',
      inputs: {
        batch: 1000,
        ingredients: [
          { name: 'Bread flour', amount: 80, flour: true },
          { name: 'Whole wheat flour', amount: 20, flour: true },
          { name: 'Water', amount: 70, flour: false },
          { name: 'Salt', amount: 2, flour: false },
          { name: 'Yeast', amount: 1, flour: false },
          { name: 'Olive oil', amount: 5, flour: false },
        ],
      },
      outputs: {
        total: 1000,
        flourTotal: 561.798,
        percentTotal: 178,
        recipe: [
          { grams: 449.438 },
          { grams: 112.36 },
          { grams: 393.258 },
          { grams: 11.236 },
          { grams: 5.618 },
          { grams: 28.09 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'From 500 g of flour',
      inputs: {
        basis: 'flour',
        batch: 500,
        ingredients: [
          { name: 'Flour', amount: 100, flour: true },
          { name: 'Water', amount: 65, flour: false },
          { name: 'Salt', amount: 2, flour: false },
        ],
      },
      outputs: { total: 835, recipe: [{ grams: 500 }, { grams: 325 }, { grams: 10 }] },
    },
    {
      title: 'Weights to percentages',
      inputs: {
        given: 'weight',
        basis: 'asIs',
        ingredients: [
          { name: 'Flour', amount: 400, flour: true },
          { name: 'Milk', amount: 240, flour: false },
          { name: 'Butter', amount: 60, flour: false },
        ],
      },
      outputs: {
        total: 700,
        percentTotal: 175,
        recipe: [{ percent: 100 }, { percent: 60 }, { percent: 15 }],
      },
    },
  ],
  refusals: [
    { inputs: { ingredients: [{ name: 'Water', amount: 70, flour: false }] }, message: 'as flour' },
  ],
});
