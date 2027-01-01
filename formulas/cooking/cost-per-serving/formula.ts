import { defineFormula, f, sum } from 'formulast';

export default defineFormula({
  title: 'Cost per serving',
  summary: 'Adds up the ingredient cost of a recipe and divides it by the servings it makes.',
  about:
    'For each ingredient, enter what the package cost, how much it holds, and how much the recipe uses, in the same unit. Only the portion used is charged. This helps with meal planning and pricing food for sale. A target food cost percentage suggests a menu price; restaurants often aim for around 25–35%. Labor, energy, and waste are left out unless you add them as extras.',
  tags: [
    'recipe cost',
    'food cost',
    'meal prep',
    'cost per portion',
    'menu pricing',
    'budget',
    'catering',
    'what does each serving cost',
  ],
  equation:
    'ingredient cost = package price × amount used ÷ package size\ncost per serving = (ingredients + extras) ÷ servings\nmenu price = cost per serving ÷ target food cost',
  inputs: {
    servings: f.number({ label: 'Servings made', min: 0.5, max: 100000 }),
    ingredients: f.table({
      label: 'Ingredients',
      min: 1,
      max: 60,
      help: 'Use the same unit for package size and amount used in each row.',
      columns: {
        name: f.text({ label: 'Ingredient', maxLength: 60 }),
        price: f.money({ label: 'Package price', min: 0, max: 1e6 }),
        size: f.number({ label: 'Package size', min: 0.001, max: 1e7 }),
        used: f.number({ label: 'Used', min: 0, max: 1e7 }),
      },
    }),
    extras: f.money({
      label: 'Other costs for the batch',
      min: 0,
      max: 1e7,
      default: 0,
      advanced: true,
    }),
    foodCost: f.optional(
      f.percent({
        label: 'Target food cost',
        min: 1,
        max: 100,
        advanced: true,
        help: 'Share of the selling price spent on ingredients.',
      }),
    ),
  },
  outputs: {
    perServing: f.money({ label: 'Cost per serving' }),
    total: f.money({ label: 'Total batch cost' }),
    menuPrice: f.optional(f.money({ label: 'Suggested price per serving' })),
    breakdown: f.table({
      label: 'Cost by ingredient',
      columns: {
        name: f.text({ label: 'Ingredient' }),
        cost: f.money({ label: 'Cost' }),
        share: f.percent({ label: 'Share', decimals: 0 }),
      },
    }),
  },
  compute: ({ servings, ingredients, extras, foodCost }) => {
    const rows = ingredients.map((i) => ({ name: i.name, cost: (i.price * i.used) / i.size }));
    if (extras > 0) rows.push({ name: 'Other costs', cost: extras });
    const total = sum(rows.map((r) => r.cost));
    const perServing = total / servings;
    return {
      perServing,
      total,
      menuPrice: foodCost === null ? null : perServing / (foodCost / 100),
      breakdown: rows
        .map((r) => ({ ...r, share: total > 0 ? (r.cost / total) * 100 : 0 }))
        .sort((a, b) => b.cost - a.cost),
    };
  },
  examples: [
    {
      title: 'Spaghetti for four',
      inputs: {
        servings: 4,
        ingredients: [
          { name: 'Spaghetti (g)', price: 2, size: 500, used: 400 },
          { name: 'Ground beef (g)', price: 9, size: 500, used: 500 },
          { name: 'Canned tomatoes', price: 1.5, size: 1, used: 2 },
          { name: 'Parmesan (g)', price: 6, size: 200, used: 80 },
        ],
      },
      outputs: {
        total: 16,
        perServing: 4,
        breakdown: [
          { cost: 9, share: 56.25 },
          { cost: 3 },
          { cost: 2.4 },
          { cost: 1.6, share: 10 },
        ],
      },
    },
    {
      title: 'Pricing cookies',
      inputs: {
        servings: 24,
        extras: 2,
        foodCost: 25,
        ingredients: [
          { name: 'Butter (g)', price: 5, size: 454, used: 227 },
          { name: 'Chocolate (g)', price: 7, size: 300, used: 300 },
          { name: 'Pantry staples', price: 2.5, size: 1, used: 1 },
        ],
      },
      outputs: { total: 14, perServing: 0.5833, menuPrice: 2.3333 },
      tolerance: 0.0001,
    },
  ],
});
