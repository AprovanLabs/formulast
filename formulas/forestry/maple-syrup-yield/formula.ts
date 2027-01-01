import { defineFormula, f } from 'formulast';
import { measure, result, units } from '../_shared/common';

const RULES = {
  revised: [87.1, 0.32],
  revisedHigh: [88.2, 0.32],
  original: [86, 0],
} as const;

export default defineFormula({
  title: 'Maple syrup yield',
  summary:
    'Estimates how much syrup a batch of maple sap will make and how much sap each gallon takes.',
  about:
    'The Jones rule of 86, from 1946, divides 86 by the sugar content of sap to get the sap needed for one unit of syrup. Sap at 2 °Brix takes about 43 gallons per gallon. The University of Vermont revised the rule in 2013 for today’s denser syrup standards and for sap concentrated by reverse osmosis, where the old rule drifts. Use 66.9 °Brix where that higher minimum applies, as in Vermont. The ratio holds in any volume unit. Spills, filtering, and sap left in the pan trim the real yield.',
  tags: [
    'maple syrup',
    'jones rule of 86',
    'sap to syrup',
    'brix',
    'sugaring',
    'how much sap for syrup',
    'maple sugaring',
    'reverse osmosis',
  ],
  equation:
    'original: S = 86 ÷ X\n66.0 °Brix syrup: S = 87.1 ÷ X − 0.32\n66.9 °Brix syrup: S = 88.2 ÷ X − 0.32\nsyrup = sap ÷ S\nwater removed = sap − syrup',
  sources: [
    {
      title:
        'Perkins, T. and Isselhardt, M. (2013). The “Jones Rule of 86” revisited. Maple Syrup Digest',
      url: 'https://mapleresearch.org/wp-content/uploads/1013jonesruleof86.pdf',
    },
  ],
  inputs: {
    units: units(),
    sap: measure('gal', 'L', { label: 'Sap collected', min: 0.1, max: 10000000 }),
    brix: f.number({
      label: 'Sugar content of sap',
      unit: '°Brix',
      min: 0.5,
      max: 40,
      step: 0.1,
      help: 'Raw maple sap is usually around 2. Concentrated sap can be much higher.',
    }),
    rule: f.choice({
      label: 'Rule',
      default: 'revised',
      options: {
        revised: 'Revised, 66.0 °Brix syrup',
        revisedHigh: 'Revised, 66.9 °Brix syrup',
        original: 'Original rule of 86',
      },
    }),
    rate: f.optional(
      measure('gal/h', 'L/h', {
        label: 'Evaporation rate',
        min: 0.1,
        max: 100000,
        help: 'Water your evaporator boils off per hour.',
      }),
    ),
  },
  outputs: {
    syrup: result('Syrup yield', 'gal', 'L', 2),
    ratio: f.number({ label: 'Sap per unit of syrup', unit: 'to 1', decimals: 1 }),
    water: result('Water to remove', 'gal', 'L', 1),
    hours: f.optional(f.number({ label: 'Boiling time', unit: 'h', decimals: 1 })),
  },
  compute: ({ sap, brix, rule, rate }) => {
    const [k, c] = RULES[rule];
    const ratio = k / brix - c;
    const syrup = sap / ratio;
    const water = sap - syrup;
    return { syrup, ratio, water, hours: rate === null ? null : water / rate };
  },
  examples: [
    {
      title: 'Backyard batch',
      inputs: { sap: 100, brix: 2, rate: 10 },
      outputs: { syrup: 2.31320842, ratio: 43.23, water: 97.68679158, hours: 9.768679158 },
    },
    {
      title: 'Classic rule of 86',
      inputs: { sap: 430, brix: 2, rule: 'original' },
      outputs: { syrup: 10, ratio: 43, water: 420 },
    },
    {
      title: 'Concentrate for 66.9 °Brix syrup',
      inputs: { sap: 500, brix: 10, rule: 'revisedHigh' },
      outputs: { syrup: 58.82352941, ratio: 8.5, water: 441.1764706 },
    },
    {
      title: 'Metric batch',
      inputs: { units: 'metric', sap: 200, brix: 2.5, rate: 30 },
      outputs: { syrup: 5.793742758, ratio: 34.52, water: 194.2062572, hours: 6.473541908 },
    },
  ],
});
