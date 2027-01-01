import { defineFormula, f } from 'formulast';
import { measure, names, need, result, units } from '../_shared/common';

/** Years per inch of diameter. */
const FACTORS = {
  whiteOak: ['White oak', 5],
  redOak: ['Red oak', 4],
  pinOak: ['Pin oak', 3],
  sugarMaple: ['Sugar maple', 5],
  redMaple: ['Red maple', 4.5],
  silverMaple: ['Silver maple', 3],
  blackWalnut: ['Black walnut', 4.5],
  blackCherry: ['Black cherry', 5],
  greenAsh: ['Green ash', 4],
  americanElm: ['American elm', 4],
  basswood: ['Basswood (linden)', 3],
  cottonwood: ['Cottonwood', 2],
  aspen: ['Aspen', 2],
  riverBirch: ['River birch', 3.5],
  whiteBirch: ['White birch', 5],
  shagbarkHickory: ['Shagbark hickory', 7.5],
  ironwood: ['Ironwood', 7],
  dogwood: ['Dogwood', 7],
  redbud: ['Redbud', 7],
} as const;

export default defineFormula({
  title: 'Tree age estimate',
  summary:
    'Gives a rough age for a living tree from its trunk size and a growth factor for its species.',
  about:
    'Measure around the trunk 4.5 ft (1.4 m) above the ground. Each species has a growth factor, the typical number of years it takes to add an inch of diameter. The method assumes steady growth for life, while soil, water, climate, crowding, and stress all change the pace, and old trees add less each year. Treat the answer as a ballpark. For yard and park trees, Purdue’s arborist often takes about 25% off as a personal rule of thumb. Counting rings on a core or stump is the accurate way.',
  tags: [
    'tree age',
    'how old is my tree',
    'growth factor',
    'trunk circumference',
    'dbh',
    'arborist',
    'dendrology',
  ],
  equation: 'diameter = circumference ÷ π\nage = diameter in inches × growth factor',
  sources: [
    {
      title: 'Purcell, L. (2018). How Old Is My Tree? Purdue Landscape Report',
      url: 'https://purduelandscapereport.org/article/how-old-is-my-tree/',
    },
    {
      title: 'Grosse Ile Nature and Land Conservancy: Estimating the Age of a Tree',
      url: 'https://www.ginlc.org/estimating-age-of-a-tree',
    },
  ],
  inputs: {
    units: units(),
    species: f.choice({
      label: 'Species',
      default: 'whiteOak',
      options: { ...names(FACTORS), custom: 'Other (enter growth factor)' },
    }),
    customFactor: f.optional(
      f.number({
        label: 'Growth factor',
        unit: 'years per inch',
        min: 0.5,
        max: 30,
        when: { species: 'custom' },
      }),
    ),
    measured: f.choice({
      label: 'Measurement',
      default: 'circumference',
      options: { circumference: 'Circumference', diameter: 'Diameter' },
    }),
    size: measure('in', 'cm', { label: 'Trunk size at breast height', min: 0.5, max: 1500 }),
    setting: f.choice({
      label: 'Setting',
      default: 'woodland',
      options: { woodland: 'Woodland', yard: 'Yard or park (25% less)' },
    }),
  },
  outputs: {
    age: f.number({ label: 'Estimated age', unit: 'years', decimals: 0 }),
    diameter: result('Trunk diameter', 'in', 'cm', 1),
    factor: f.number({ label: 'Growth factor', unit: 'years per inch', decimals: 1 }),
    growth: result('Diameter growth assumed', 'in/year', 'cm/year', 2),
  },
  compute: (i) => {
    const perInch = i.units === 'us' ? 1 : 2.54;
    const factor =
      i.species === 'custom'
        ? need(i.customFactor, 'a growth factor', 'customFactor')
        : FACTORS[i.species][1];
    const diameter = i.measured === 'diameter' ? i.size : i.size / Math.PI;
    const k = i.setting === 'yard' ? 0.75 : 1;
    return {
      age: (diameter / perInch) * factor * k,
      diameter,
      factor,
      growth: perInch / (factor * k),
    };
  },
  examples: [
    {
      title: 'White oak 70 inches around',
      inputs: { size: 70 },
      outputs: { age: 111.4, diameter: 22.28 },
      tolerance: 0.05,
    },
    {
      title: 'The same oak in a yard',
      inputs: { size: 22, measured: 'diameter', setting: 'yard' },
      outputs: { age: 82.5 },
    },
    {
      title: 'Small white oak',
      inputs: { size: 41 },
      outputs: { age: 65, diameter: 13.05 },
      tolerance: 0.3,
    },
    {
      title: 'Red maple in centimeters',
      inputs: { units: 'metric', species: 'redMaple', size: 150 },
      outputs: { age: 84.59022566, diameter: 47.74648293, growth: 0.5644444444 },
    },
    {
      title: 'Custom growth factor',
      inputs: { species: 'custom', customFactor: 6, measured: 'diameter', size: 18 },
      outputs: { age: 108 },
    },
  ],
});
