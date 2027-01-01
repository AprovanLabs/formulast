import { defineFormula, f, round } from 'formulast';

export default defineFormula({
  title: 'Recipe scaling',
  summary: 'Scales every ingredient in a recipe to a different number of servings.',
  about:
    'Multiplies each quantity by the ratio of servings wanted to servings the recipe makes. Scaling works well for most cooking. For large changes in baking, leavening and seasoning may need less than a straight multiple, and cooking times do not scale with quantity.',
  tags: ['recipe converter', 'servings', 'portions', 'ingredients', 'baking', 'scale'],
  equation: 'new quantity = quantity × servings wanted ÷ original servings',
  inputs: {
    original: f.number({ label: 'Recipe serves', min: 0.25, max: 10000 }),
    wanted: f.number({ label: 'Servings wanted', min: 0.25, max: 10000 }),
    ingredients: f.table({
      label: 'Ingredients',
      min: 1,
      max: 60,
      columns: {
        name: f.text({ label: 'Ingredient', maxLength: 80 }),
        quantity: f.number({ label: 'Quantity', min: 0, max: 1e6 }),
        unit: f.text({ label: 'Unit', maxLength: 20 }),
      },
    }),
  },
  outputs: {
    factor: f.number({ label: 'Scale factor', unit: '×', decimals: 2 }),
    scaled: f.table({
      label: 'Scaled ingredients',
      columns: {
        name: f.text({ label: 'Ingredient' }),
        quantity: f.number({ label: 'Quantity' }),
        unit: f.text({ label: 'Unit' }),
      },
    }),
  },
  compute: ({ original, wanted, ingredients }) => {
    const factor = wanted / original;
    return {
      factor,
      scaled: ingredients.map((i) => ({
        name: i.name,
        quantity: round(i.quantity * factor, 2),
        unit: i.unit,
      })),
    };
  },
  examples: [
    {
      title: 'Pancakes for six',
      inputs: {
        original: 4,
        wanted: 6,
        ingredients: [
          { name: 'Flour', quantity: 200, unit: 'g' },
          { name: 'Milk', quantity: 300, unit: 'ml' },
          { name: 'Eggs', quantity: 2, unit: '' },
          { name: 'Baking powder', quantity: 2, unit: 'tsp' },
        ],
      },
      outputs: {
        factor: 1.5,
        scaled: [{ quantity: 300 }, { quantity: 450 }, { quantity: 3 }, { quantity: 3 }],
      },
    },
    {
      title: 'Halved',
      inputs: {
        original: 8,
        wanted: 4,
        ingredients: [{ name: 'Rice', quantity: 3, unit: 'cups' }],
      },
      outputs: { factor: 0.5, scaled: [{ name: 'Rice', quantity: 1.5, unit: 'cups' }] },
    },
  ],
});
