import { defineFormula, f } from 'formulast';
import { G_PER_OZ, ML_PER_CUP, unitsField, us } from '../_shared/cooking-expansion';

// [label, water per cup dry, cups cooked per cup dry, grams per cup dry, cooking time]
const GRAINS = {
  whiteRice: ['White rice, long grain', 2, 3, 185, '15–20 min'],
  instantRice: ['Instant rice', 1, 2, 95, '5 min'],
  brownRice: ['Brown rice', 2.5, 3, 185, '25–45 min'],
  wildRice: ['Wild rice', 3, 3.5, 160, '45–55 min'],
  quinoa: ['Quinoa', 2, 3, 170, '12–15 min'],
  couscous: ['Couscous, whole wheat', 2, 3, 173, '10 min off the heat'],
  bulgur: ['Bulgur', 2, 3, 140, '10–12 min'],
  barley: ['Barley, hulled', 3, 3.5, 184, '45–60 min'],
  millet: ['Millet', 2.5, 4, 200, '25–35 min'],
  rolledOats: ['Oats, rolled', 2, 2.25, 81, 'About 10 min'],
  steelOats: ['Oats, steel cut', 4, 3, 140, '30 min'],
  polenta: ['Polenta (cornmeal)', 4, 2.5, 122, '25–30 min'],
  sorghum: ['Sorghum', 4, 3, 192, '25–40 min'],
  wheatBerries: ['Wheat berries', 4, 2.5, 192, 'Soak overnight, then 45–60 min'],
} as const;
type Grain = keyof typeof GRAINS;

const options = {
  ...Object.fromEntries(Object.entries(GRAINS).map(([k, g]) => [k, g[0]])),
  pasta: 'Pasta, dried',
  custom: 'Custom grain',
} as Record<Grain | 'pasta' | 'custom', string>;

// 2 oz of dry pasta makes 1 cup, boiled in 4 to 6 quarts of water per pound.
const PASTA_G_PER_CUP = 2 * G_PER_OZ;

export default defineFormula({
  title: 'Grain and pasta yield',
  summary: 'Works out the dry rice, grain, or pasta and the water needed for a number of servings.',
  about:
    'Most grains roughly triple in volume as they cook. Say how much cooked food each person should get and this works backward to the dry amount, by volume and by weight, plus the water to cook it in. Ratios and yields are typical stovetop figures from published cooking charts, and weights per cup come mostly from USDA data. Pasta uses 2 oz (57 g) dry per cooked cup and 4 to 6 quarts of boiling water per pound, which is drained off. Brands, pots, and rice cookers differ, so follow the package when it disagrees or enter your own ratio.',
  tags: [
    'rice',
    'pasta',
    'quinoa',
    'grains',
    'rice to water ratio',
    'servings',
    'cooking yield',
    'how much rice per person',
    'how much pasta per person',
  ],
  equation:
    'cooked = servings × portion\ndry = cooked ÷ yield per cup dry\nwater = dry × water per cup dry\npasta: 2 oz dry per cooked cup',
  sources: [
    {
      title: 'Whole Grains Council, Cooking Whole Grains',
      url: 'https://wholegrainscouncil.org/whole-grains-101/cooking-whole-grains/',
    },
    {
      title: 'Montana State University Extension, Rice',
      url: 'https://www.montana.edu/extension/buyeatlivebetter/other_nep_resources/fact_sheets/rice/',
    },
    {
      title: 'New Mexico State University Extension, Cooking Whole Grains',
      url: 'https://bernalilloextension.nmsu.edu/documents/med-handouts5b.pdf',
    },
    {
      title: 'University of Arizona Campus Health, Whole Grain Preparation Chart',
      url: 'https://www.health.arizona.edu/sites/default/files/whole_grain_preparation_and_yields.pdf',
    },
    {
      title: 'National Pasta Association, Portion Sizes and Cooking Techniques',
      url: 'https://sharethepasta.org/cooking-pasta/tips/portion-sizes/',
    },
    {
      title: 'USDA FoodData Central and King Arthur Baking ingredient weights',
      url: 'https://fdc.nal.usda.gov/',
    },
  ],
  inputs: {
    units: unitsField('g, mL', 'oz, cups'),
    grain: f.choice({ label: 'Grain or pasta', options, default: 'whiteRice' }),
    servings: f.number({ label: 'Servings', min: 0.5, max: 1000 }),
    portion: f.number({
      label: 'Cooked amount per serving',
      unit: 'mL',
      min: 25,
      max: 2000,
      default: 240,
      follows: us('cups', { min: 0.1, max: 8, step: 0.25, default: 1 }),
    }),
    customWater: f.number({
      label: 'Water per part of dry grain',
      min: 0.5,
      max: 10,
      default: 2,
      when: { grain: 'custom' },
      help: 'By volume. Enter 2 for two cups of water per cup of grain.',
    }),
    customYield: f.number({
      label: 'Cooked volume per part of dry grain',
      min: 1,
      max: 10,
      default: 3,
      when: { grain: 'custom' },
    }),
    customWeight: f.optional(
      f.number({
        label: 'Weight of one US cup dry',
        unit: 'g',
        min: 20,
        max: 400,
        when: { grain: 'custom' },
      }),
    ),
  },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Lead' }),
    dryWeight: f.optional(
      f.number({
        label: 'Dry amount by weight',
        unit: 'g',
        decimals: 0,
        follows: us('oz', { decimals: 1 }),
      }),
    ),
    dryVolume: f.optional(
      f.number({
        label: 'Dry amount by volume',
        unit: 'mL',
        decimals: 0,
        follows: us('cups', { decimals: 2 }),
      }),
    ),
    water: f.number({
      label: 'Water',
      unit: 'mL',
      decimals: 0,
      follows: us('cups', { decimals: 2 }),
      help: 'For pasta this is the least water to boil it in.',
    }),
    waterMax: f.optional(
      f.number({
        label: 'Upper end of water range',
        unit: 'mL',
        decimals: 0,
        follows: us('cups', { decimals: 2 }),
      }),
    ),
    cooked: f.number({
      label: 'Cooked yield',
      unit: 'mL',
      decimals: 0,
      follows: us('cups', { decimals: 2 }),
    }),
    time: f.optional(f.text({ label: 'Typical cooking time' })),
  },
  compute: (i) => {
    const imperial = i.units === 'us';
    const cups = (i.servings * i.portion) / (imperial ? 1 : ML_PER_CUP);
    const vol = (c: number) => (imperial ? c : c * ML_PER_CUP);
    const wt = (g: number) => (imperial ? g / G_PER_OZ : g);
    if (i.grain === 'pasta') {
      const grams = cups * PASTA_G_PER_CUP;
      const pounds = grams / (16 * G_PER_OZ);
      return {
        lead: 'dryWeight',
        dryWeight: wt(grams),
        dryVolume: null,
        water: vol(pounds * 16),
        waterMax: vol(pounds * 24),
        cooked: vol(cups),
        time: 'See the package; drain after cooking',
      };
    }
    const [, ratio, expansion, perCup, time] =
      i.grain === 'custom'
        ? ['', i.customWater, i.customYield, i.customWeight, null]
        : GRAINS[i.grain];
    const dry = cups / expansion;
    return {
      lead: imperial || perCup === null ? 'dryVolume' : 'dryWeight',
      dryWeight: perCup === null ? null : wt(dry * perCup),
      dryVolume: vol(dry),
      water: vol(dry * ratio),
      waterMax: null,
      cooked: vol(cups),
      time,
    };
  },
  examples: [
    {
      title: 'White rice for four',
      inputs: { servings: 4, portion: 250 },
      outputs: { dryWeight: 260.65, dryVolume: 333.33, water: 666.67, cooked: 1000 },
      tolerance: 0.01,
    },
    {
      title: 'Quinoa in cups',
      inputs: { units: 'us', grain: 'quinoa', servings: 6, portion: 0.75 },
      outputs: { lead: 'dryVolume', dryVolume: 1.5, water: 3, dryWeight: 8.995, cooked: 4.5 },
      tolerance: 0.001,
    },
    {
      title: 'A pound of pasta',
      inputs: { units: 'us', grain: 'pasta', servings: 8 },
      outputs: { dryWeight: 16, dryVolume: null, water: 16, waterMax: 24, cooked: 8 },
    },
    {
      title: 'Custom grain',
      inputs: { grain: 'custom', servings: 5, portion: 200, customWater: 3, customYield: 2.5 },
      outputs: { lead: 'dryVolume', dryWeight: null, dryVolume: 400, water: 1200, time: null },
    },
  ],
});
