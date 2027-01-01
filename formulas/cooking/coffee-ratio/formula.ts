import { check, defineFormula, f } from 'formulast';
import { ML_PER_FLOZ } from '../_shared/units';

export default defineFormula({
  title: 'Coffee ratio',
  summary: 'Works out the coffee or water for a brew at your chosen ratio.',
  about:
    'Brew ratios compare grams of coffee with grams of water, and a milliliter of water weighs about a gram. Filter coffee usually lands between 1:15 and 1:18, French press around 1:12 to 1:15, cold brew concentrate near 1:5 to 1:8, and espresso near 1:2. The Specialty Coffee Association tests brewers at 55 g per liter, about 1:18. Ground coffee holds back roughly twice its weight in water, so a filter brew yields a little less than you pour in.',
  tags: [
    'coffee',
    'brew ratio',
    'pour over',
    'french press',
    'cold brew',
    'espresso',
    'coffee to water',
    'how much coffee should i use',
  ],
  equation: 'coffee (g) = water (g) ÷ ratio\nbrewed coffee ≈ water − 2 × coffee',
  sources: [
    {
      title:
        'Specialty Coffee Association, SCA Standard 310-2021, Home Coffee Brewers (55 g/kg test ratio)',
    },
  ],
  inputs: {
    known: f.choice({
      label: 'Start from',
      default: 'water',
      options: { water: 'Water in ml or g', floz: 'Water in US fl oz', coffee: 'Coffee in g' },
    }),
    amount: f.number({
      label: 'Water',
      unit: 'ml',
      min: 1,
      max: 20000,
      follows: { known: { floz: { unit: 'fl oz' }, coffee: { label: 'Coffee', unit: 'g' } } },
    }),
    ratio: f.number({
      label: 'Parts water per part coffee',
      min: 1,
      max: 30,
      step: 0.5,
      default: 16,
      help: '16 means 1:16. Lower is stronger.',
    }),
  },
  outputs: {
    coffee: f.number({ label: 'Coffee', unit: 'g', decimals: 1 }),
    water: f.number({ label: 'Water', unit: 'ml', decimals: 0 }),
    waterOz: f.number({ label: 'Water in fluid ounces', unit: 'fl oz', decimals: 1 }),
    perLiter: f.number({ label: 'Strength', unit: 'g/L', decimals: 1 }),
    brewed: f.optional(f.number({ label: 'Approximate brewed yield', unit: 'ml', decimals: 0 })),
  },
  headline: { known: { coffee: 'water' } },
  compute: ({ known, amount, ratio }) => {
    const water =
      known === 'coffee' ? amount * ratio : known === 'floz' ? amount * ML_PER_FLOZ : amount;
    const coffee = water / ratio;
    check(coffee <= 5000, 'That is a very large batch. Check the amount.', 'amount');
    return {
      coffee,
      water,
      waterOz: water / ML_PER_FLOZ,
      perLiter: 1000 / ratio,
      brewed: ratio >= 4 ? water - 2 * coffee : null,
    };
  },
  examples: [
    {
      title: 'Two mugs of pour-over',
      inputs: { amount: 500 },
      outputs: { coffee: 31.25, perLiter: 62.5, brewed: 437.5 },
    },
    {
      title: 'From 20 g of beans',
      inputs: { known: 'coffee', amount: 20, ratio: 15 },
      outputs: { water: 300, brewed: 260 },
    },
    {
      title: '12 fl oz at 1:18',
      inputs: { known: 'floz', amount: 12, ratio: 18 },
      outputs: { water: 354.88, coffee: 19.716 },
      tolerance: 0.01,
    },
    {
      title: 'Espresso',
      inputs: { known: 'coffee', amount: 18, ratio: 2 },
      outputs: { water: 36, brewed: null },
    },
  ],
});
