import { check, defineFormula, f } from 'formulast';
import { G_PER_OZ } from '../_shared/cooking-expansion';

const G_PER_TSP = 3;
const G_PER_PACKET = 7;

export default defineFormula({
  title: 'Yeast conversion',
  summary: 'Converts an amount of instant, active dry, or fresh yeast into the other kinds.',
  about:
    'Fresh yeast is mostly water, so a recipe needs about three times as much of it by weight as instant yeast. The default ratios are the general guidelines for professional bakers published by King Arthur Baking: 0.33 g of instant or 0.4 g of active dry yeast for each gram of fresh. For ordinary home recipes, King Arthur and many yeast makers now swap instant and active dry one for one; choose that option to match. Follow the maker’s ratio when the package gives one. Spoon measures assume 3 g of dry yeast per teaspoon and 7 g per packet. Fresh yeast is best weighed.',
  tags: [
    'yeast',
    'instant yeast',
    'active dry yeast',
    'fresh yeast',
    'cake yeast',
    'baking',
    'bread',
    'yeast substitute',
    'how much yeast to use',
  ],
  equation:
    'instant = fresh × 0.33\nactive dry = fresh × 0.4 (or × 0.33 for one-for-one)\nwater adjustment = recipe yeast weight − substitute yeast weight',
  sources: [
    {
      title: 'King Arthur Baking, Yeast (professional reference)',
      url: 'https://www.kingarthurbaking.com/pro/reference/yeast',
    },
    {
      title: 'King Arthur Baking, Active dry vs. instant yeast',
      url: 'https://www.kingarthurbaking.com/blog/2022/08/15/active-dry-versus-instant-yeast',
    },
    {
      title: 'King Arthur Baking, Ingredient Weight Chart',
      url: 'https://www.kingarthurbaking.com/learn/ingredient-weight-chart',
    },
  ],
  inputs: {
    amount: f.number({ label: 'Amount in the recipe', min: 0.01, max: 10000 }),
    measure: f.choice({
      label: 'Measured in',
      default: 'g',
      options: {
        g: 'Grams',
        oz: 'Ounces',
        tsp: 'Teaspoons (dry yeast)',
        tbsp: 'Tablespoons (dry yeast)',
        packets: '7 g packets (dry yeast)',
      },
    }),
    from: f.choice({
      label: 'Yeast in the recipe',
      options: { instant: 'Instant', active: 'Active dry', fresh: 'Fresh (cake)' },
    }),
    to: f.choice({
      label: 'Yeast you have',
      options: { instant: 'Instant', active: 'Active dry', fresh: 'Fresh (cake)' },
    }),
    ratio: f.choice({
      label: 'Instant to active dry',
      default: 'pro',
      advanced: true,
      options: { pro: 'Professional ratio (0.33 : 0.4)', even: 'One for one' },
    }),
  },
  outputs: {
    needed: f.number({
      label: 'Yeast to use',
      unit: 'g',
      decimals: 1,
      follows: {
        to: {
          instant: { label: 'Instant yeast to use' },
          active: { label: 'Active dry yeast to use' },
          fresh: { label: 'Fresh yeast to use' },
        },
      },
    }),
    teaspoons: f.optional(f.number({ label: 'In teaspoons', unit: 'tsp', decimals: 2 })),
    packets: f.optional(f.number({ label: 'In 7 g packets', decimals: 2 })),
    ounces: f.number({ label: 'In ounces', unit: 'oz', decimals: 2 }),
    waterChange: f.optional(
      f.number({
        label: 'Water adjustment',
        unit: 'g',
        decimals: 0,
        help: 'Add this much water to keep the dough weight the same, or remove it if negative.',
      }),
    ),
    instant: f.number({ label: 'Equivalent instant', unit: 'g', decimals: 1 }),
    active: f.number({ label: 'Equivalent active dry', unit: 'g', decimals: 1 }),
    fresh: f.number({ label: 'Equivalent fresh', unit: 'g', decimals: 1 }),
  },
  compute: ({ amount, measure, from, to, ratio }) => {
    check(
      from !== 'fresh' || measure === 'g' || measure === 'oz',
      'Enter fresh yeast by weight, in grams or ounces.',
      'measure',
    );
    const per = { g: 1, oz: G_PER_OZ, tsp: G_PER_TSP, tbsp: 3 * G_PER_TSP, packets: G_PER_PACKET };
    const factor = { instant: 0.33, active: ratio === 'even' ? 0.33 : 0.4, fresh: 1 };
    const grams = amount * per[measure];
    const fresh = grams / factor[from];
    const needed = fresh * factor[to];
    const dry = to !== 'fresh';
    return {
      needed,
      teaspoons: dry ? needed / G_PER_TSP : null,
      packets: dry ? needed / G_PER_PACKET : null,
      ounces: needed / G_PER_OZ,
      waterChange: dry !== (from !== 'fresh') ? grams - needed : null,
      instant: fresh * factor.instant,
      active: fresh * factor.active,
      fresh,
    };
  },
  examples: [
    {
      title: 'Fresh yeast to instant',
      inputs: { amount: 21, from: 'fresh', to: 'instant' },
      outputs: { needed: 6.93, teaspoons: 2.31, active: 8.4, waterChange: 14.07 },
    },
    {
      title: 'Instant to active dry',
      inputs: { amount: 10, from: 'instant', to: 'active' },
      outputs: { needed: 12.1212, fresh: 30.303, waterChange: null },
      tolerance: 0.001,
    },
    {
      title: 'Two teaspoons of active dry',
      inputs: { amount: 2, measure: 'tsp', from: 'active', to: 'instant' },
      outputs: { needed: 4.95, teaspoons: 1.65 },
    },
    {
      title: 'One packet, swapped for fresh',
      inputs: { amount: 1, measure: 'packets', from: 'active', to: 'fresh', ratio: 'even' },
      outputs: { needed: 21.2121, teaspoons: null, waterChange: -14.2121 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { amount: 2, measure: 'tsp', from: 'fresh', to: 'instant' }, message: 'by weight' },
  ],
});
