import { check, defineFormula, f, sum } from 'formulast';
import { KG_PER_LB, L_PER_GAL, unitsField, us } from '../_shared/cooking-expansion';

export default defineFormula({
  title: 'Beer recipe gravity',
  summary: 'Predicts original gravity, final gravity, and color of a beer from its grain bill.',
  about:
    'Each fermentable has a potential in points per pound per gallon (PPG): about 37 for base malt, 34 for crystal malt, 44 for dry extract, and 46 for sugar. Mashed grain yields only part of that, set by your brewhouse efficiency, while extract and sugar count in full. Final gravity applies the yeast’s apparent attenuation to the whole bill, so a large sugar addition will finish a little drier than shown. Color uses Dan Morey’s equation on the malts’ Lovibond ratings. It holds up to about 50 SRM and ignores darkening during the boil.',
  tags: [
    'original gravity',
    'og',
    'final gravity',
    'grain bill',
    'srm',
    'beer color',
    'morey',
    'homebrew',
    'beer recipe',
    'what will my og be',
  ],
  equation:
    'points = Σ pounds × PPG × efficiency ÷ gallons\nOG = 1 + points ÷ 1000\nFG = 1 + points × (1 − attenuation) ÷ 1000\nABV % = (OG − FG) × 131.25\nMCU = Σ pounds × °L ÷ gallons\nSRM = 1.4922 × MCU^0.6859\nEBC = SRM × 1.97',
  sources: [
    {
      title: 'Brewer’s Friend, OG Calculator: Original Gravity, FG and ABV',
      url: 'https://www.brewersfriend.com/allgrain-ogfg/',
    },
    {
      title: 'Craft Beer & Brewing, Seeing the Color in your Future (Morey equation)',
      url: 'https://www.beerandbrewing.com/seeing-the-color-in-your-future',
    },
    {
      title: 'BeerSmith, Beer Color: Understanding SRM, Lovibond and EBC',
      url: 'https://beersmith.com/blog/2008/04/29/beer-color-understanding-srm-lovibond-and-ebc/',
    },
  ],
  inputs: {
    units: unitsField('L, kg', 'gal, lb'),
    volume: f.number({
      label: 'Batch volume after the boil',
      unit: 'L',
      min: 1,
      max: 10000,
      follows: us('gal', { min: 0.25, max: 2500 }),
    }),
    fermentables: f.table({
      label: 'Fermentables',
      min: 1,
      max: 20,
      columns: {
        name: f.optional(f.text({ label: 'Ingredient', maxLength: 60 })),
        weight: f.number({
          label: 'Weight',
          unit: 'kg',
          min: 0.001,
          max: 5000,
          follows: us('lb', { max: 10000 }),
        }),
        ppg: f.number({
          label: 'Potential',
          unit: 'PPG',
          min: 0,
          max: 46.5,
          default: 37,
          help: 'Gravity points from one pound in one US gallon.',
        }),
        color: f.number({ label: 'Color', unit: '°L', min: 0, max: 1000, default: 2 }),
        kind: f.choice({
          label: 'Type',
          default: 'grain',
          options: { grain: 'Mashed grain', extract: 'Extract or sugar' },
        }),
      },
    }),
    efficiency: f.percent({ label: 'Brewhouse efficiency', min: 10, max: 100, default: 75 }),
    attenuation: f.percent({ label: 'Yeast attenuation', min: 0, max: 100, default: 75 }),
  },
  outputs: {
    og: f.number({ label: 'Original gravity', decimals: 3 }),
    fg: f.number({ label: 'Final gravity', decimals: 3 }),
    abv: f.percent({ label: 'Alcohol by volume', decimals: 1 }),
    srm: f.number({ label: 'Color', unit: 'SRM', decimals: 1 }),
    ebc: f.number({ label: 'Color in EBC', unit: 'EBC', decimals: 1 }),
    mcu: f.number({ label: 'Malt color units', decimals: 1 }),
    totalWeight: f.number({
      label: 'Total fermentables',
      unit: 'kg',
      decimals: 2,
      follows: us('lb'),
    }),
    breakdown: f.table({
      label: 'By ingredient',
      columns: {
        name: f.text({ label: 'Ingredient' }),
        share: f.percent({ label: 'Share of bill', decimals: 1 }),
        points: f.number({ label: 'Gravity points', decimals: 1 }),
      },
    }),
  },
  compute: ({ units, volume, fermentables, efficiency, attenuation }) => {
    const gallons = units === 'us' ? volume : volume / L_PER_GAL;
    const pounds = (w: number) => (units === 'us' ? w : w / KG_PER_LB);
    const totalWeight = sum(fermentables.map((x) => x.weight));
    const breakdown = fermentables.map((x, i) => ({
      name: x.name?.trim() || `Ingredient ${i + 1}`,
      share: (x.weight / totalWeight) * 100,
      points: (pounds(x.weight) * x.ppg * (x.kind === 'grain' ? efficiency / 100 : 1)) / gallons,
    }));
    const points = sum(breakdown.map((b) => b.points));
    check(
      points <= 250,
      'That is too much fermentable for this volume. Check the weights and batch size.',
      'fermentables',
    );
    const left = points * (1 - attenuation / 100);
    const mcu = sum(fermentables.map((x) => pounds(x.weight) * x.color)) / gallons;
    const srm = 1.4922 * mcu ** 0.6859;
    return {
      og: 1 + points / 1000,
      fg: 1 + left / 1000,
      abv: ((points - left) / 1000) * 131.25,
      srm,
      ebc: srm * 1.97,
      mcu,
      totalWeight,
      breakdown,
    };
  },
  examples: [
    {
      title: 'Amber ale',
      inputs: {
        volume: 20,
        fermentables: [
          { name: 'Pale ale malt', weight: 4.5, ppg: 37, color: 3 },
          { name: 'Crystal 60', weight: 0.4, ppg: 34, color: 60 },
        ],
      },
      outputs: { og: 1.05636, fg: 1.01409, abv: 5.5482, mcu: 15.6476, srm: 9.8424, ebc: 19.3895 },
      tolerance: 0.0002,
    },
    {
      title: 'Published gravity example',
      inputs: { units: 'us', volume: 5.5, attenuation: 72, fermentables: [{ weight: 10 }] },
      outputs: { og: 1.05045, fg: 1.01413, abv: 4.768 },
      tolerance: 0.0001,
    },
    {
      title: 'Published color example',
      inputs: {
        units: 'us',
        volume: 5,
        fermentables: [
          { weight: 10, color: 1.8 },
          { weight: 1, ppg: 34, color: 60 },
        ],
      },
      outputs: { mcu: 15.6, srm: 9.82, og: 1.0606 },
      tolerance: 0.005,
    },
    {
      title: 'Extract and sugar',
      inputs: {
        units: 'us',
        volume: 5,
        fermentables: [
          { name: 'Dry extract', weight: 6, ppg: 44, color: 4, kind: 'extract' },
          { name: 'Sugar', weight: 1, ppg: 46, color: 0, kind: 'extract' },
        ],
      },
      outputs: {
        og: 1.062,
        fg: 1.0155,
        srm: 4.376,
        breakdown: [{ points: 52.8 }, { points: 9.2 }],
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { volume: 2, fermentables: [{ weight: 10 }] }, message: 'too much fermentable' },
  ],
});
