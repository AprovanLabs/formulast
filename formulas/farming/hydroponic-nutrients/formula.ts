import { defineFormula, f } from 'formulast';
import { L_PER_GAL } from '../_shared/common';

const ELEMENTS = [
  ['n', 'Nitrogen', 'N'],
  ['p', 'Phosphorus', 'P'],
  ['k', 'Potassium', 'K'],
  ['ca', 'Calcium', 'Ca'],
  ['mg', 'Magnesium', 'Mg'],
  ['s', 'Sulfur', 'S'],
  ['fe', 'Iron', 'Fe'],
  ['mn', 'Manganese', 'Mn'],
  ['zn', 'Zinc', 'Zn'],
  ['cu', 'Copper', 'Cu'],
  ['b', 'Boron', 'B'],
  ['mo', 'Molybdenum', 'Mo'],
] as const;
type El = (typeof ELEMENTS)[number][0];

/** Percent of each element by weight. */
const SALTS: Record<string, { name: string; pct: Partial<Record<El, number>> }> = {
  calciumNitrate: { name: 'Calcium nitrate (15.5-0-0, 19% Ca)', pct: { n: 15.5, ca: 19 } },
  potassiumNitrate: { name: 'Potassium nitrate (13-0-44)', pct: { n: 13, k: 36.53 } },
  mkp: { name: 'Monopotassium phosphate (0-52-34)', pct: { p: 22.69, k: 28.22 } },
  magnesiumSulfate: { name: 'Magnesium sulfate (9.1% Mg)', pct: { mg: 9.1, s: 12.0 } },
  potassiumSulfate: { name: 'Potassium sulfate (0-0-50, 18% S)', pct: { k: 41.51, s: 18 } },
  ammoniumNitrate: { name: 'Ammonium nitrate (34-0-0)', pct: { n: 34 } },
  map: { name: 'Monoammonium phosphate (12-61-0)', pct: { n: 12, p: 26.62 } },
  ironChelate: { name: 'Iron chelate (10% Fe)', pct: { fe: 10 } },
  manganeseSulfate: { name: 'Manganese sulfate (31% Mn)', pct: { mn: 31, s: 18.09 } },
  zincSulfate: { name: 'Zinc sulfate (35.5% Zn)', pct: { zn: 35.5, s: 17.41 } },
  copperSulfate: { name: 'Copper sulfate (25% Cu)', pct: { cu: 25, s: 12.61 } },
  borax: { name: 'Borax (11% B)', pct: { b: 11 } },
  molybdate: { name: 'Sodium molybdate (39% Mo)', pct: { mo: 39 } },
};

export default defineFormula({
  title: 'Hydroponic nutrients',
  summary:
    'Adds up the parts per million of each nutrient that a mix of fertilizer salts delivers.',
  about:
    'Converts the grams of each fertilizer dissolved in a volume of water into milligrams per liter of each element, which equals parts per million. Label figures for phosphate and potash are already converted to elemental phosphorus and potassium, and sulfur is worked out from the sulfate in each salt. For a concentrated stock fed through an injector, enter the stock volume and the injector ratio, such as 100 for 1:100. Analyses are typical; check your own labels, and add whatever your source water already carries. Keep calcium apart from sulfates and phosphates in concentrated stock so they don’t precipitate.',
  tags: [
    'hydroponics',
    'nutrient solution',
    'ppm',
    'fertilizer',
    'greenhouse',
    'how much nutrient to add',
    'stock solution',
  ],
  equation:
    'ppm = grams × 1000 × element share ÷ (liters × concentration)\nP = P₂O₅ × 0.436\nK = K₂O × 0.830',
  sources: [
    {
      title:
        'Penn State Extension: Hydroponics Systems: Using the Two Basic Equations to Calculate a Nutrient Solution Recipe',
      url: 'https://extension.psu.edu/hydroponics-systems-using-the-two-basic-equations-to-calculate-a-nutrient-solution-recipe',
    },
  ],
  inputs: {
    volume: f.number({ label: 'Volume of water', min: 0.1, max: 1e7 }),
    volumeUnit: f.choice({
      label: 'Volume unit',
      default: 'l',
      options: { l: 'Liters', gal: 'US gallons' },
    }),
    mix: f.table({
      label: 'Fertilizers',
      min: 1,
      max: 20,
      columns: {
        salt: f.choice({
          label: 'Fertilizer',
          options: Object.fromEntries(Object.entries(SALTS).map(([k, s]) => [k, s.name])),
        }),
        grams: f.number({ label: 'Amount', unit: 'g', min: 0, max: 1e7 }),
      },
    }),
    concentration: f.number({
      label: 'Stock concentration',
      unit: '×',
      min: 1,
      max: 1000,
      default: 1,
      help: 'Use 1 when mixing straight into the reservoir, or the injector ratio for stock.',
    }),
  },
  outputs: {
    nitrogen: f.number({ label: 'Nitrogen', unit: 'ppm', decimals: 1 }),
    phosphorus: f.number({ label: 'Phosphorus', unit: 'ppm', decimals: 1 }),
    potassium: f.number({ label: 'Potassium', unit: 'ppm', decimals: 1 }),
    calcium: f.number({ label: 'Calcium', unit: 'ppm', decimals: 1 }),
    magnesium: f.number({ label: 'Magnesium', unit: 'ppm', decimals: 1 }),
    total: f.number({
      label: 'Total fertilizer dissolved',
      unit: 'g/L',
      decimals: 2,
      help: 'In the final solution, after any dilution.',
    }),
    nutrients: f.table({
      label: 'All nutrients supplied',
      columns: {
        nutrient: f.text({ label: 'Nutrient' }),
        symbol: f.text({ label: 'Symbol' }),
        ppm: f.number({ label: 'Concentration', unit: 'ppm', decimals: 3 }),
      },
    }),
  },
  compute: ({ volume, volumeUnit, mix, concentration }) => {
    const liters = volume * (volumeUnit === 'gal' ? L_PER_GAL : 1) * concentration;
    const sum: Partial<Record<El, number>> = {};
    let grams = 0;
    for (const row of mix) {
      grams += row.grams;
      const pct = SALTS[row.salt].pct;
      for (const [el] of ELEMENTS) {
        const p = pct[el];
        if (p !== undefined) sum[el] = (sum[el] ?? 0) + (row.grams * 10 * p) / liters;
      }
    }
    return {
      nitrogen: sum.n ?? 0,
      phosphorus: sum.p ?? 0,
      potassium: sum.k ?? 0,
      calcium: sum.ca ?? 0,
      magnesium: sum.mg ?? 0,
      total: grams / liters,
      nutrients: ELEMENTS.filter(([el]) => (sum[el] ?? 0) > 0).map(([el, nutrient, symbol]) => ({
        nutrient,
        symbol,
        ppm: sum[el]!,
      })),
    };
  },
  examples: [
    {
      title: '100 liter reservoir',
      inputs: {
        volume: 100,
        mix: [
          { salt: 'calciumNitrate', grams: 95 },
          { salt: 'potassiumNitrate', grams: 60 },
          { salt: 'mkp', grams: 25 },
          { salt: 'magnesiumSulfate', grams: 50 },
          { salt: 'ironChelate', grams: 2.5 },
          { salt: 'borax', grams: 0.3 },
        ],
      },
      outputs: {
        nitrogen: 225.25,
        total: 2.328,
        nutrients: [
          { nutrient: 'Nitrogen', ppm: 225.25 },
          { nutrient: 'Phosphorus', ppm: 56.725 },
          { nutrient: 'Potassium', ppm: 289.73 },
          { nutrient: 'Calcium', ppm: 180.5 },
          { nutrient: 'Magnesium', ppm: 45.5 },
          { nutrient: 'Sulfur', ppm: 60 },
          { nutrient: 'Iron', ppm: 2.5 },
          { nutrient: 'Boron', ppm: 0.33 },
        ],
      },
    },
    {
      title: 'Published 100× stock recipe',
      inputs: {
        volume: 5,
        volumeUnit: 'gal',
        concentration: 100,
        mix: [
          { salt: 'calciumNitrate', grams: 895.3 },
          { salt: 'mkp', grams: 262 },
          { salt: 'potassiumNitrate', grams: 885 },
          { salt: 'ammoniumNitrate', grams: 86.7 },
          { salt: 'magnesiumSulfate', grams: 498.5 },
          { salt: 'ironChelate', grams: 18.9 },
        ],
      },
      outputs: { nitrogen: 150, phosphorus: 31, potassium: 210, calcium: 90, magnesium: 24 },
      tolerance: 1.5,
    },
    {
      title: 'Sulfates and trace elements',
      inputs: {
        volume: 50,
        mix: [
          { salt: 'potassiumSulfate', grams: 20 },
          { salt: 'map', grams: 10 },
          { salt: 'manganeseSulfate', grams: 0.2 },
          { salt: 'zincSulfate', grams: 0.05 },
          { salt: 'copperSulfate', grams: 0.02 },
          { salt: 'molybdate', grams: 0.01 },
        ],
      },
      outputs: {
        nutrients: [
          { nutrient: 'Nitrogen', ppm: 24 },
          { nutrient: 'Phosphorus', ppm: 53.24 },
          { nutrient: 'Potassium', ppm: 166.04 },
          { nutrient: 'Sulfur', ppm: 72.94814 },
          { nutrient: 'Manganese', ppm: 1.24 },
          { nutrient: 'Zinc', ppm: 0.355 },
          { nutrient: 'Copper', ppm: 0.1 },
          { nutrient: 'Molybdenum', ppm: 0.078 },
        ],
      },
      tolerance: 0.00001,
    },
  ],
});
