import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Sourdough hydration',
  summary: 'Finds the overall hydration of sourdough, counting the flour and water in the starter.',
  about:
    'A sourdough starter or levain carries its own flour and water, so the dough’s real hydration differs from the water and flour you add at mixing. This splits the starter into its parts and adds them to the totals. Prefermented flour, the share of all flour that comes from the starter, is a better guide to fermentation speed than starter weight alone. Add a target hydration to see how much water to use at mixing and how that differs from your current amount.',
  tags: [
    'sourdough',
    'hydration',
    'levain',
    'starter',
    'bread',
    'baking',
    'bakers percentage',
    'prefermented flour',
    'what is my dough hydration',
  ],
  equation:
    'starter flour = starter ÷ (1 + starter hydration)\nstarter water = starter − starter flour\nhydration = total water ÷ total flour × 100\nprefermented flour = starter flour ÷ total flour × 100\nwater for target = total flour × target hydration − starter water\nwater change = water for target − water added',
  inputs: {
    flour: f.number({ label: 'Flour added', unit: 'g', min: 1, max: 100000 }),
    water: f.number({ label: 'Water added', unit: 'g', min: 0, max: 100000 }),
    starter: f.number({ label: 'Starter or levain', unit: 'g', min: 0, max: 50000 }),
    starterHydration: f.percent({
      label: 'Starter hydration',
      min: 40,
      max: 200,
      default: 100,
      help: '100% is equal weights of flour and water.',
    }),
    salt: f.number({ label: 'Salt', unit: 'g', min: 0, max: 5000, default: 0, advanced: true }),
    target: f.optional(f.percent({ label: 'Target hydration', min: 40, max: 150, advanced: true })),
  },
  outputs: {
    hydration: f.percent({ label: 'Overall hydration', decimals: 1 }),
    totalFlour: f.number({ label: 'Total flour', unit: 'g', decimals: 0 }),
    totalWater: f.number({ label: 'Total water', unit: 'g', decimals: 0 }),
    prefermented: f.percent({ label: 'Prefermented flour', decimals: 1 }),
    inoculation: f.percent({ label: 'Starter as share of added flour', decimals: 1 }),
    dough: f.number({ label: 'Total dough', unit: 'g', decimals: 0 }),
    saltShare: f.optional(f.percent({ label: 'Salt share of total flour', decimals: 1 })),
    waterForTarget: f.optional(
      f.number({
        label: 'Water to use for target',
        unit: 'g',
        decimals: 0,
        help: 'Replaces the water added. Excludes the water in the starter.',
      }),
    ),
    waterChange: f.optional(
      f.number({
        label: 'Change in water for target',
        unit: 'g',
        decimals: 0,
        help: 'Positive means more water than you entered, negative means less.',
      }),
    ),
  },
  compute: ({ flour, water, starter, starterHydration, salt, target }) => {
    const sf = starter / (1 + starterHydration / 100);
    const sw = starter - sf;
    const totalFlour = flour + sf;
    const totalWater = water + sw;
    const need = target === null ? null : (totalFlour * target) / 100 - sw;
    return {
      hydration: (totalWater / totalFlour) * 100,
      totalFlour,
      totalWater,
      prefermented: (sf / totalFlour) * 100,
      inoculation: (starter / flour) * 100,
      dough: totalFlour + totalWater + salt,
      saltShare: salt > 0 ? (salt / totalFlour) * 100 : null,
      waterForTarget: need === null || need < 0 ? null : need,
      waterChange: need === null || need < 0 ? null : need - water,
    };
  },
  examples: [
    {
      title: 'Country loaf',
      inputs: { flour: 500, water: 350, starter: 100, salt: 11 },
      outputs: {
        hydration: 72.727,
        totalFlour: 550,
        totalWater: 400,
        prefermented: 9.091,
        inoculation: 20,
        dough: 961,
        saltShare: 2,
      },
      tolerance: 0.001,
    },
    {
      title: 'Stiff starter',
      inputs: { flour: 450, water: 300, starter: 150, starterHydration: 60 },
      outputs: { hydration: 65.517, prefermented: 17.241 },
      tolerance: 0.001,
    },
    {
      title: 'Aiming for 75%',
      inputs: { flour: 500, water: 350, starter: 100, target: 75 },
      outputs: { waterForTarget: 362.5, waterChange: 12.5 },
    },
    {
      title: 'Lowering hydration to 70%',
      inputs: { flour: 500, water: 350, starter: 100, target: 70 },
      outputs: { waterForTarget: 335, waterChange: -15 },
    },
  ],
});
