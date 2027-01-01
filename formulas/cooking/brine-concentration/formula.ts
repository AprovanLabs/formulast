import { defineFormula, f } from 'formulast';
import { G_PER_OZ, ML_PER_CUP, unitBy } from '../_shared/units';

const WATER = { g: 1, l: 1000, cup: ML_PER_CUP, qt: 4 * ML_PER_CUP, gal: 16 * ML_PER_CUP };
const SALT = {
  table: ['Table or canning salt', 6],
  morton: ['Morton coarse kosher salt', 4.8],
  diamond: ['Diamond Crystal kosher salt', 2.8],
} as const;

export default defineFormula({
  title: 'Brine concentration',
  summary: 'Works out the salt needed for a brine of a given strength, by weight and by spoon.',
  about:
    'Weighing salt is far more reliable than measuring it, because a spoonful of flaky kosher salt can hold half as much as table salt. Recipes define brine strength in two ways: salt as a share of the finished brine, or salt as a share of the water alone. For an equilibrium brine or a vegetable ferment, include the weight of the food with the water. Meat brines are often 5–8% and vegetable ferments 2–3%. Spoon measures are approximate.',
  tags: [
    'brine',
    'salt',
    'salinity',
    'fermentation',
    'pickling',
    'kosher salt',
    'equilibrium brine',
    'sauerkraut',
    'how much salt for brine',
  ],
  equation: 'share of brine: salt = water × p ÷ (1 − p)\nshare of water: salt = water × p',
  sources: [
    {
      title:
        'UC Master Food Preservers, Salt for preserving and cooking (salt weights per teaspoon)',
      url: 'https://ucanr.edu/sites/default/files/2023-11/390575.pdf',
    },
  ],
  caution:
    'For fermenting or preserving, follow a tested recipe. Too little salt can let food spoil. Use plain salt, never curing salt, with these figures.',
  inputs: {
    water: f.number({
      label: 'Water',
      ...unitBy('waterUnit', { l: 'L', g: 'g', cup: 'cups', qt: 'qt', gal: 'gal' }),
      min: 0.1,
      max: 100000,
    }),
    waterUnit: f.choice({
      label: 'Water unit',
      default: 'l',
      options: {
        g: 'Grams or ml',
        l: 'Liters',
        cup: 'US cups',
        qt: 'US quarts',
        gal: 'US gallons',
      },
    }),
    strength: f.percent({ label: 'Brine strength', min: 0.1, max: 26, step: 0.5, default: 5 }),
    saltType: f.choice({
      label: 'Salt',
      default: 'table',
      options: { table: SALT.table[0], morton: SALT.morton[0], diamond: SALT.diamond[0] },
    }),
    basis: f.choice({
      label: 'Strength is salt as a share of',
      default: 'brine',
      advanced: true,
      options: { brine: 'The finished brine', water: 'The water (and food) alone' },
    }),
    food: f.number({
      label: 'Food to include',
      unit: 'g',
      min: 0,
      max: 100000,
      default: 0,
      advanced: true,
      help: 'For equilibrium brines and ferments.',
    }),
  },
  outputs: {
    salt: f.number({ label: 'Salt', unit: 'g', decimals: 1 }),
    ounces: f.number({ label: 'In ounces', unit: 'oz', decimals: 2 }),
    tablespoons: f.number({ label: 'About this many tablespoons', unit: 'tbsp', decimals: 1 }),
    teaspoons: f.number({ label: 'Or teaspoons', unit: 'tsp', decimals: 1 }),
    base: f.number({ label: 'Water and food', unit: 'g', decimals: 0 }),
    ofTotal: f.percent({ label: 'Salt share of the total', decimals: 2 }),
  },
  compute: ({ water, waterUnit, strength, saltType, basis, food }) => {
    const base = water * WATER[waterUnit] + food;
    const p = strength / 100;
    const salt = basis === 'brine' ? (base * p) / (1 - p) : base * p;
    const tsp = salt / SALT[saltType][1];
    return {
      salt,
      ounces: salt / G_PER_OZ,
      tablespoons: tsp / 3,
      teaspoons: tsp,
      base,
      ofTotal: (salt / (base + salt)) * 100,
    };
  },
  examples: [
    {
      title: 'One liter at 5%',
      inputs: { water: 1 },
      outputs: { salt: 52.632, ofTotal: 5, teaspoons: 8.772 },
      tolerance: 0.001,
    },
    {
      title: '5% of the water',
      inputs: { water: 1000, waterUnit: 'g', basis: 'water', saltType: 'diamond' },
      outputs: { salt: 50, teaspoons: 17.857, ofTotal: 4.762 },
      tolerance: 0.001,
    },
    {
      title: 'Ferment with vegetables',
      inputs: { water: 1, food: 1000, strength: 3, basis: 'water', saltType: 'morton' },
      outputs: { salt: 60, teaspoons: 12.5 },
    },
    {
      title: 'A gallon at 6%',
      inputs: { water: 1, waterUnit: 'gal', strength: 6, basis: 'water' },
      outputs: { base: 3785.41, salt: 227.12 },
      tolerance: 0.01,
    },
  ],
});
