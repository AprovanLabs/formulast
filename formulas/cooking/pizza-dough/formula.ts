import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Pizza dough',
  summary: 'Works out flour, water, salt, and yeast for a batch of pizza dough balls.',
  about:
    'Start from the number and weight of dough balls and this scales a baker’s-percentage recipe to match. Neapolitan dough is typically 250–280 g per ball at 60–65% hydration with 2.5–3% salt and no oil. New York style runs wetter or similar with a little oil and sugar. Yeast depends on time and temperature: about 0.1–0.3% instant yeast for a long or cold rise, and 0.5–1% for same-day dough. A small allowance covers what sticks to the bowl.',
  tags: [
    'pizza',
    'dough',
    'neapolitan',
    'baking',
    'bakers percentage',
    'hydration',
    'dough balls',
    'how much flour for pizza dough',
  ],
  equation:
    'total dough = balls × ball weight × (1 + allowance)\nflour = total dough ÷ (1 + sum of percentages ÷ 100)\neach ingredient = flour × percentage ÷ 100',
  inputs: {
    balls: f.integer({ label: 'Dough balls', min: 1, max: 500 }),
    ballWeight: f.number({ label: 'Weight per ball', unit: 'g', min: 50, max: 3000, default: 260 }),
    hydration: f.percent({ label: 'Hydration', min: 40, max: 100, default: 65 }),
    salt: f.percent({ label: 'Salt', min: 0, max: 6, step: 0.1, default: 2.8 }),
    yeast: f.percent({ label: 'Yeast', min: 0, max: 5, step: 0.05, default: 0.3 }),
    oil: f.percent({ label: 'Oil', min: 0, max: 20, default: 0, advanced: true }),
    sugar: f.percent({ label: 'Sugar', min: 0, max: 20, default: 0, advanced: true }),
    allowance: f.percent({
      label: 'Extra for bowl loss',
      min: 0,
      max: 20,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    flourGrams: f.number({ label: 'Flour', unit: 'g', decimals: 0 }),
    waterGrams: f.number({ label: 'Water', unit: 'g', decimals: 0 }),
    saltGrams: f.number({ label: 'Salt', unit: 'g', decimals: 1 }),
    yeastGrams: f.number({ label: 'Yeast', unit: 'g', decimals: 1 }),
    oilGrams: f.number({ label: 'Oil', unit: 'g', decimals: 1 }),
    sugarGrams: f.number({ label: 'Sugar', unit: 'g', decimals: 1 }),
    total: f.number({ label: 'Total dough', unit: 'g', decimals: 0 }),
  },
  compute: (i) => {
    const total = i.balls * i.ballWeight * (1 + i.allowance / 100);
    const parts = i.hydration + i.salt + i.yeast + i.oil + i.sugar;
    const flour = total / (1 + parts / 100);
    const of = (p: number) => (flour * p) / 100;
    return {
      flourGrams: flour,
      waterGrams: of(i.hydration),
      saltGrams: of(i.salt),
      yeastGrams: of(i.yeast),
      oilGrams: of(i.oil),
      sugarGrams: of(i.sugar),
      total,
    };
  },
  examples: [
    {
      title: 'Four Neapolitan pizzas',
      inputs: { balls: 4, ballWeight: 250 },
      outputs: {
        flourGrams: 594.884,
        waterGrams: 386.675,
        saltGrams: 16.657,
        yeastGrams: 1.785,
        total: 1000,
      },
      tolerance: 0.001,
    },
    {
      title: 'Two New York pies',
      inputs: { balls: 2, ballWeight: 400, hydration: 70, salt: 2.5, yeast: 0.5, oil: 3, sugar: 2 },
      outputs: { flourGrams: 449.438, oilGrams: 13.483, sugarGrams: 8.989 },
      tolerance: 0.001,
    },
    {
      title: 'Party batch with allowance',
      inputs: { balls: 6, ballWeight: 280, hydration: 62, salt: 3, yeast: 0.2, allowance: 2 },
      outputs: { total: 1713.6, flourGrams: 1037.288 },
      tolerance: 0.001,
    },
  ],
});
