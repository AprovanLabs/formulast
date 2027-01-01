import { defineFormula, f } from 'formulast';
import { LB, metric, need, unitsIn } from '../_shared/sea';

// Divisor and the power of girth in the product of three lengths.
const FISH = {
  bass: { d: 1200, g: 1 },
  trout: { d: 800, g: 2 },
  marine: { d: 800, g: 2 },
  walleye: { d: 2700, g: 0 },
  pike: { d: 3500, g: 0 },
  sunfish: { d: 1200, g: 0 },
};

export default defineFormula({
  title: 'Fish weight',
  summary:
    'Estimates what a fish weighs from its length and girth, so it can go back without a scale.',
  about:
    'These are the rules of thumb published by the Wisconsin and South Carolina wildlife agencies. Measure girth around the thickest part of the body. For marine game fish, measure length from the lower jaw to the fork of the tail. Walleye, pike, and sunfish need length only. Condition varies with season and water, so expect the estimate to miss by a fair margin on unusually thin or heavy fish.',
  tags: [
    'fish weight formula',
    'length girth',
    'bass weight',
    'catch and release',
    'how much does my fish weigh',
    'fishing',
    'walleye weight',
  ],
  equation:
    'bass: L² × G ÷ 1200\ntrout and marine game fish: L × G² ÷ 800\nwalleye: L³ ÷ 2700\npike: L³ ÷ 3500\nsunfish: L³ ÷ 1200\ninches in, pounds out',
  sources: [
    {
      title: 'Wisconsin DNR, Estimating fish weight',
      url: 'https://dnr.wisconsin.gov/topic/Fishing/questions/estfishweight',
    },
    {
      title: 'South Carolina DNR, Estimating Fish Weight',
      url: 'https://www.dnr.sc.gov/marine/tagfish/weight.html',
    },
  ],
  inputs: {
    species: f.choice({
      label: 'Species',
      default: 'bass',
      options: {
        bass: 'Bass',
        trout: 'Trout',
        marine: 'Marine game fish',
        walleye: 'Walleye',
        pike: 'Northern pike',
        sunfish: 'Sunfish',
      },
    }),
    units: unitsIn('us'),
    length: f.number({
      label: 'Length',
      unit: 'in',
      min: 2,
      max: 200,
      follows: metric('cm', { min: 5, max: 500 }),
    }),
    girth: f.optional(
      f.number({
        label: 'Girth',
        unit: 'in',
        min: 1,
        max: 150,
        when: { species: ['bass', 'trout', 'marine'] },
        follows: metric('cm', { min: 2, max: 400 }),
      }),
    ),
  },
  outputs: {
    pounds: f.number({ label: 'Estimated weight', unit: 'lb', decimals: 2 }),
    kg: f.number({ label: 'Estimated weight', unit: 'kg', decimals: 2 }),
    lbOz: f.text({ label: 'Pounds and ounces' }),
  },
  headline: { units: { metric: 'kg' } },
  compute: ({ species, units, length, girth }) => {
    const k = units === 'metric' ? 1 / 2.54 : 1;
    const { d, g } = FISH[species];
    const L = length * k;
    const G = g ? need(girth, 'girth', 'the girth') * k : 1;
    const pounds = (L ** (3 - g) * G ** g) / d;
    const oz = Math.round(pounds * 16);
    return { pounds, kg: pounds * LB, lbOz: `${Math.floor(oz / 16)} lb ${oz % 16} oz` };
  },
  examples: [
    {
      title: 'Largemouth bass',
      inputs: { length: 20, girth: 15 },
      outputs: { pounds: 5, lbOz: '5 lb 0 oz' },
    },
    {
      title: 'Wisconsin DNR walleye example',
      inputs: { species: 'walleye', length: 16 },
      outputs: { pounds: 1.5 },
      tolerance: 0.02,
    },
    {
      title: 'South Carolina DNR red drum example',
      inputs: { species: 'marine', length: 36, girth: 19 },
      outputs: { pounds: 16.245, lbOz: '16 lb 4 oz' },
    },
    {
      title: 'Trout in centimeters',
      inputs: { species: 'trout', units: 'metric', length: 50.8, girth: 25.4 },
      outputs: { pounds: 2.5, kg: 1.133980925 },
    },
    { title: 'Pike', inputs: { species: 'pike', length: 35 }, outputs: { pounds: 12.25 } },
    { title: 'Sunfish', inputs: { species: 'sunfish', length: 8 }, outputs: { pounds: 0.4266667 } },
  ],
});
