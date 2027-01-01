import { check, defineFormula, f } from 'formulast';

const NUTRIENTS = [
  ['calories', 'Calories', 'kcal', 2000],
  ['fat', 'Total fat', 'g', 78],
  ['saturated', 'Saturated fat', 'g', 20],
  ['carbs', 'Total carbohydrate', 'g', 275],
  ['fiber', 'Dietary fiber', 'g', 28],
  ['protein', 'Protein', 'g', 50],
  ['sodium', 'Sodium', 'mg', 2300],
] as const;

const amount = (label: string, unit: string) =>
  f.number({ label, unit, min: 0, max: 100000, default: 0 });

export default defineFormula({
  title: 'Recipe nutrition',
  summary: 'Adds up calories and nutrients from ingredient labels and splits them per serving.',
  about:
    'For each ingredient, copy the values from its label or a food database, the amount those values describe, and the amount the recipe uses in the same unit. For values per 100 g, enter 100 as the label amount. For one egg, enter 1 and the number of eggs. US and Canadian labels count fiber inside total carbohydrate. UK, EU, Australian, and New Zealand labels list it separately, so choose that option and fiber is added back to give total carbohydrate. Percent Daily Value uses the US FDA reference amounts for a 2,000-calorie diet. The split of energy among fat, carbohydrate, and protein uses 9, 4, and 4 kcal per gram. Cooking losses, drained fat, and rounding on labels are not accounted for.',
  tags: [
    'nutrition',
    'calories per serving',
    'recipe calories',
    'macros',
    'nutrition facts',
    'daily value',
    'meal prep',
    'how many calories in my recipe',
  ],
  equation:
    'ingredient total = label value × amount used ÷ label amount\ntotal carbohydrate = label carbohydrate (+ fiber when listed separately)\nper serving = sum of totals ÷ servings\n% Daily Value = per serving ÷ Daily Value × 100',
  sources: [
    {
      title: 'US FDA, Daily Value on the Nutrition and Supplement Facts Labels',
      url: 'https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels',
    },
    { title: 'USDA FoodData Central (example values)', url: 'https://fdc.nal.usda.gov/' },
    {
      title: 'Regulation (EU) No 1169/2011, Annex I (carbohydrate and fibre)',
      url: 'https://eur-lex.europa.eu/eli/reg/2011/1169/oj',
    },
  ],
  caution: 'An estimate for home cooking. It is not a compliant nutrition label or medical advice.',
  inputs: {
    servings: f.number({ label: 'Servings made', min: 0.25, max: 10000 }),
    carbsLabel: f.choice({
      label: 'Carbohydrate on the label',
      default: 'withFiber',
      options: {
        withFiber: 'Includes fiber (US, Canada)',
        withoutFiber: 'Excludes fiber (UK, EU, Australia)',
      },
      help: 'When fiber is excluded, it is added to give total carbohydrate in the results.',
    }),
    ingredients: f.table({
      label: 'Ingredients',
      min: 1,
      max: 60,
      help: 'Enter nutrients for the label amount, with fiber counted inside carbs. Use the same unit for both amounts in a row.',
      follows: {
        carbsLabel: {
          withoutFiber: {
            help: 'Enter nutrients for the label amount, with fiber left out of carbs. Use the same unit for both amounts in a row.',
          },
        },
      },
      columns: {
        name: f.text({ label: 'Ingredient', maxLength: 60 }),
        used: f.number({ label: 'Used', min: 0, max: 1e6 }),
        basis: f.number({ label: 'Label amount', min: 0.01, max: 1e6, default: 100 }),
        calories: f.number({ label: 'Calories', unit: 'kcal', min: 0, max: 100000 }),
        fat: amount('Fat', 'g'),
        saturated: amount('Sat. fat', 'g'),
        carbs: amount('Carbs', 'g'),
        fiber: amount('Fiber', 'g'),
        protein: amount('Protein', 'g'),
        sodium: amount('Sodium', 'mg'),
      },
    }),
  },
  outputs: {
    caloriesPerServing: f.number({ label: 'Calories per serving', unit: 'kcal', decimals: 0 }),
    totalCalories: f.number({ label: 'Calories in the whole recipe', unit: 'kcal', decimals: 0 }),
    proteinPerServing: f.number({ label: 'Protein per serving', unit: 'g', decimals: 1 }),
    carbsPerServing: f.number({
      label: 'Carbohydrate per serving',
      unit: 'g',
      decimals: 1,
      help: 'Total carbohydrate, including fiber.',
    }),
    fatPerServing: f.number({ label: 'Fat per serving', unit: 'g', decimals: 1 }),
    fatShare: f.optional(f.percent({ label: 'Energy from fat', decimals: 0 })),
    carbsShare: f.optional(f.percent({ label: 'Energy from carbohydrate', decimals: 0 })),
    proteinShare: f.optional(f.percent({ label: 'Energy from protein', decimals: 0 })),
    nutrients: f.table({
      label: 'Nutrition breakdown',
      columns: {
        nutrient: f.text({ label: 'Nutrient' }),
        perServing: f.number({ label: 'Per serving', decimals: 1 }),
        dailyValue: f.percent({ label: '% Daily Value', decimals: 0 }),
        total: f.number({ label: 'Whole recipe', decimals: 1 }),
      },
    }),
    byIngredient: f.table({
      label: 'Calories by ingredient',
      columns: {
        name: f.text({ label: 'Ingredient' }),
        kcal: f.number({ label: 'Calories', unit: 'kcal', decimals: 0 }),
        share: f.percent({ label: 'Share', decimals: 0 }),
      },
    }),
  },
  compute: ({ servings, carbsLabel, ingredients }) => {
    const apart = carbsLabel === 'withoutFiber';
    const total = { calories: 0, fat: 0, saturated: 0, carbs: 0, fiber: 0, protein: 0, sodium: 0 };
    const each = ingredients.map((row, i) => {
      const name = row.name.trim() || `Ingredient ${i + 1}`;
      check(
        row.saturated <= row.fat,
        `${name}: saturated fat can’t exceed total fat.`,
        'ingredients',
      );
      check(
        apart || row.fiber <= row.carbs,
        `${name}: fiber can’t exceed total carbohydrate. If the label lists fiber separately, choose “Excludes fiber”.`,
        'ingredients',
      );
      const k = row.used / row.basis;
      for (const [key] of NUTRIENTS) total[key] += row[key] * k;
      if (apart) total.carbs += row.fiber * k;
      return { name, kcal: row.calories * k };
    });
    const energy = total.fat * 9 + total.carbs * 4 + total.protein * 4;
    const share = (e: number) => (energy > 0 ? (e / energy) * 100 : null);
    return {
      caloriesPerServing: total.calories / servings,
      totalCalories: total.calories,
      proteinPerServing: total.protein / servings,
      carbsPerServing: total.carbs / servings,
      fatPerServing: total.fat / servings,
      fatShare: share(total.fat * 9),
      carbsShare: share(total.carbs * 4),
      proteinShare: share(total.protein * 4),
      nutrients: NUTRIENTS.map(([key, label, unit, dv]) => ({
        nutrient: `${label} (${unit})`,
        perServing: total[key] / servings,
        dailyValue: (total[key] / servings / dv) * 100,
        total: total[key],
      })),
      byIngredient: each
        .sort((a, b) => b.kcal - a.kcal)
        .map((e) => ({
          ...e,
          share: total.calories > 0 ? (e.kcal / total.calories) * 100 : 0,
        })),
    };
  },
  examples: [
    {
      title: 'Pasta with tomato sauce',
      inputs: {
        servings: 4,
        ingredients: [
          {
            name: 'Dry pasta (g)',
            used: 400,
            calories: 371,
            fat: 1.5,
            saturated: 0.3,
            carbs: 74.7,
            fiber: 3.2,
            protein: 13,
            sodium: 6,
          },
          {
            name: 'Crushed tomatoes (g)',
            used: 800,
            calories: 32,
            fat: 0.3,
            carbs: 7.3,
            fiber: 1.9,
            protein: 1.6,
            sodium: 186,
          },
          { name: 'Olive oil (g)', used: 30, calories: 884, fat: 100, saturated: 13.8, sodium: 2 },
        ],
      },
      outputs: {
        caloriesPerServing: 501.3,
        totalCalories: 2005.2,
        fatShare: 16.99,
        carbsShare: 70.26,
        proteinShare: 12.75,
        nutrients: [
          { dailyValue: 25.06 },
          { perServing: 9.6, dailyValue: 12.31 },
          { perServing: 1.335 },
          { perServing: 89.3 },
          { perServing: 7, dailyValue: 25 },
          { perServing: 16.2, dailyValue: 32.4 },
          { perServing: 378.15, dailyValue: 16.44 },
        ],
      },
      tolerance: 0.006,
    },
    {
      title: 'Omelet from per-item labels',
      inputs: {
        servings: 2,
        ingredients: [
          {
            name: 'Eggs',
            used: 3,
            basis: 1,
            calories: 72,
            fat: 4.8,
            saturated: 1.6,
            carbs: 0.4,
            protein: 6.3,
            sodium: 71,
          },
          {
            name: 'Cheddar (slices)',
            used: 1,
            basis: 1,
            calories: 100,
            fat: 9.4,
            saturated: 5.3,
            carbs: 1,
            protein: 6.5,
            sodium: 185,
          },
        ],
      },
      outputs: {
        caloriesPerServing: 158,
        proteinPerServing: 12.7,
        fatShare: 65.99,
        byIngredient: [{ kcal: 216 }, { kcal: 100 }],
      },
      tolerance: 0.006,
    },
    {
      title: 'Bran from a UK label',
      inputs: {
        servings: 2,
        carbsLabel: 'withoutFiber',
        ingredients: [
          {
            name: 'Wheat bran (g)',
            used: 100,
            calories: 270,
            fat: 5,
            saturated: 1,
            carbs: 20,
            fiber: 40,
            protein: 16,
          },
        ],
      },
      outputs: {
        caloriesPerServing: 135,
        carbsPerServing: 30,
        fatShare: 12.89,
        carbsShare: 68.77,
        proteinShare: 18.34,
        nutrients: [
          { perServing: 135 },
          { perServing: 2.5 },
          { perServing: 0.5 },
          { perServing: 30, dailyValue: 10.91 },
          { perServing: 20, dailyValue: 71.43 },
          { perServing: 8 },
          { perServing: 0 },
        ],
      },
      tolerance: 0.006,
    },
    {
      title: 'Calories only',
      inputs: {
        servings: 8,
        ingredients: [{ name: 'Soup base', used: 2, basis: 1, calories: 600 }],
      },
      outputs: { caloriesPerServing: 150, fatShare: null },
    },
  ],
  refusals: [
    {
      inputs: {
        servings: 1,
        ingredients: [{ name: 'Butter', used: 10, calories: 700, fat: 10, saturated: 20 }],
      },
      message: 'saturated fat',
    },
    {
      inputs: {
        servings: 1,
        ingredients: [{ name: 'Bran', used: 100, calories: 270, carbs: 20, fiber: 40 }],
      },
      message: 'Excludes fiber',
    },
  ],
});
