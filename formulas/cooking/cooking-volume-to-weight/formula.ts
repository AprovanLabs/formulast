import { defineFormula, f, refuse } from 'formulast';
import {
  G_PER_LB,
  G_PER_OZ,
  ML_PER_CUP,
  ML_PER_FLOZ,
  ML_PER_TBSP,
  ML_PER_TSP,
  unitBy,
} from '../_shared/units';
import data from './ingredients.json';

// Grams per US cup and the FoodData Central id.
const FOODS = data as unknown as Record<string, [string, number, number]>;

const VOLUME: Record<string, number> = {
  cup: ML_PER_CUP,
  metricCup: 250,
  tbsp: ML_PER_TBSP,
  tsp: ML_PER_TSP,
  floz: ML_PER_FLOZ,
  ml: 1,
};
const MASS: Record<string, number> = { g: 1, kg: 1000, oz: G_PER_OZ, lb: G_PER_LB };

export default defineFormula({
  title: 'Cooking volume to weight',
  summary: 'Converts cups and spoons of common ingredients to grams and ounces, and back.',
  about:
    'A cup of honey weighs nearly three times as much as a cup of flour, so converting volume to weight depends on the ingredient. Weights come from USDA FoodData Central household measures. Scooping flour straight from the bag packs in more than spooning it into the cup, and some baking charts use 120 g per cup where USDA lists 125 g. Expect differences of several percent for dry goods.',
  tags: [
    'cups to grams',
    'grams to cups',
    'baking',
    'flour',
    'ingredient conversion',
    'kitchen',
    'tablespoons',
    'ounces',
    'how many grams in a cup',
  ],
  equation: 'grams = cups × grams per cup\n1 US cup = 236.6 ml = 16 tbsp = 48 tsp',
  sources: [
    {
      title: 'USDA FoodData Central, SR Legacy household measures',
      url: 'https://fdc.nal.usda.gov/',
    },
  ],
  inputs: {
    ingredient: f.choice({
      label: 'Ingredient',
      options: Object.fromEntries(Object.entries(FOODS).map(([k, v]) => [k, v[0]])),
    }),
    amount: f.number({
      label: 'Amount',
      ...unitBy('unit', {
        cup: 'cups',
        metricCup: 'cups',
        tbsp: 'tbsp',
        tsp: 'tsp',
        floz: 'fl oz',
        ml: 'ml',
        g: 'g',
        kg: 'kg',
        oz: 'oz',
        lb: 'lb',
      }),
      min: 0.01,
      max: 100000,
      step: 0.25,
    }),
    unit: f.choice({
      label: 'Unit',
      default: 'cup',
      options: {
        cup: 'US cups',
        metricCup: 'Metric cups (250 ml)',
        tbsp: 'Tablespoons',
        tsp: 'Teaspoons',
        floz: 'US fluid ounces',
        ml: 'Milliliters',
        g: 'Grams',
        kg: 'Kilograms',
        oz: 'Ounces (weight)',
        lb: 'Pounds',
      },
    }),
  },
  outputs: {
    grams: f.number({ label: 'Weight', unit: 'g', decimals: 1 }),
    ounces: f.number({ label: 'Ounces', unit: 'oz', decimals: 2 }),
    cups: f.number({ label: 'US cups', unit: 'cups', decimals: 2 }),
    tablespoons: f.number({ label: 'Tablespoons', unit: 'tbsp', decimals: 1 }),
    teaspoons: f.number({ label: 'Teaspoons', unit: 'tsp', decimals: 1 }),
    milliliters: f.number({ label: 'Volume', unit: 'ml', decimals: 0 }),
    perCup: f.number({ label: 'One US cup weighs', unit: 'g', decimals: 0 }),
    lead: f.text({ label: 'Main result', help: 'The name of the most useful output.' }),
  },
  headline: 'lead',
  compute: ({ ingredient, amount, unit }) => {
    if (!Object.hasOwn(FOODS, ingredient)) refuse('Choose an ingredient.', 'ingredient');
    const perCup = FOODS[ingredient][1];
    const grams =
      unit in MASS ? amount * MASS[unit] : ((amount * VOLUME[unit]) / ML_PER_CUP) * perCup;
    const cups = grams / perCup;
    return {
      grams,
      ounces: grams / G_PER_OZ,
      cups,
      tablespoons: cups * 16,
      teaspoons: cups * 48,
      milliliters: cups * ML_PER_CUP,
      perCup,
      lead: !(unit in MASS) ? 'grams' : cups >= 0.25 ? 'cups' : 'tablespoons',
    };
  },
  examples: [
    {
      title: 'Two cups of flour',
      inputs: { ingredient: 'flour', amount: 2 },
      outputs: { lead: 'grams', grams: 250, ounces: 8.818, tablespoons: 32 },
      tolerance: 0.001,
    },
    {
      title: 'Half a cup of butter',
      inputs: { ingredient: 'butter', amount: 0.5 },
      outputs: { grams: 113.5, tablespoons: 8 },
    },
    {
      title: '500 g of sugar in cups',
      inputs: { ingredient: 'sugar', amount: 500, unit: 'g' },
      outputs: { lead: 'cups', cups: 2.5 },
    },
    {
      title: '9 g of salt in spoons',
      inputs: { ingredient: 'salt', amount: 9, unit: 'g' },
      outputs: { lead: 'tablespoons', tablespoons: 0.5 },
    },
    {
      title: 'A tablespoon of salt',
      inputs: { ingredient: 'salt', amount: 1, unit: 'tbsp' },
      outputs: { grams: 18, teaspoons: 3 },
    },
    {
      title: 'A metric cup of milk',
      inputs: { ingredient: 'milk', amount: 1, unit: 'metricCup' },
      outputs: { grams: 257.83, milliliters: 250 },
      tolerance: 0.01,
    },
  ],
});
