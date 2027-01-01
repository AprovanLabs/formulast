import { defineFormula, f } from 'formulast';
import { L_PER_GAL, unitsField, us } from '../_shared/cooking-expansion';

type Ion = 'ca' | 'mg' | 'na' | 'cl' | 'so4' | 'hco3';
type Profile = Record<Ion, number>;
const IONS: Ion[] = ['ca', 'mg', 'na', 'cl', 'so4', 'hco3'];

// Milligrams of each ion in one gram of salt, from IUPAC standard atomic weights.
const SALTS: Record<string, Partial<Profile>> = {
  gypsum: { ca: 232.79, so4: 557.93 }, // CaSO4·2H2O
  calciumChloride: { ca: 272.62, cl: 482.29 }, // CaCl2·2H2O
  anhydrous: { ca: 361.13, cl: 638.87 }, // CaCl2
  epsom: { mg: 98.61, so4: 389.73 }, // MgSO4·7H2O
  magnesiumChloride: { mg: 119.56, cl: 348.75 }, // MgCl2·6H2O
  tableSalt: { na: 393.39, cl: 606.61 }, // NaCl
  bakingSoda: { na: 273.67, hco3: 726.33 }, // NaHCO3
};

const NAMES: Record<Ion, string> = {
  ca: 'Calcium',
  mg: 'Magnesium',
  na: 'Sodium',
  cl: 'Chloride',
  so4: 'Sulfate',
  hco3: 'Bicarbonate',
};

const source = (ion: Ion) =>
  f.number({
    label: `Source ${NAMES[ion].toLowerCase()}`,
    unit: 'ppm',
    min: 0,
    max: 2000,
    default: 0,
  });
const salt = (label: string, advanced = false) =>
  f.number({ label, unit: 'g', min: 0, max: 5000, step: 0.5, default: 0, advanced });
const level = (ion: Ion) => f.number({ label: NAMES[ion], unit: 'ppm', decimals: 0 });

export default defineFormula({
  title: 'Brewing water adjustment',
  summary: 'Shows the mineral profile of brewing water after dilution and salt additions.',
  about:
    'Start from a water report, or leave the source minerals at zero for reverse osmosis or distilled water. Enter all the water you are treating, including sparge water. Calcium of 50–150 ppm suits most beers. Sulfate sharpens hop bitterness and chloride rounds out malt, and their ratio means little when the two together are under 100 ppm. Residual alkalinity, after Kolbach, shows how strongly the water resists the acidifying effect of malt: dark beers tolerate more than pale ones. If your report gives alkalinity as CaCO₃, multiply by 1.22 to get bicarbonate. Salts are assumed to dissolve fully.',
  tags: [
    'brewing water',
    'water chemistry',
    'gypsum',
    'calcium chloride',
    'residual alkalinity',
    'sulfate chloride ratio',
    'how much gypsum to add',
    'homebrew',
    'beer',
  ],
  equation:
    'ppm = source × (1 − dilution) + Σ grams × mg per gram ÷ liters\nalkalinity as CaCO₃ = HCO₃ × 50 ÷ 61\nresidual alkalinity = alkalinity − Ca ÷ 1.4 − Mg ÷ 1.7',
  sources: [
    {
      title: 'Brewer’s Friend, Mash Chemistry and Brewing Water Calculator (Kolbach, Palmer)',
      url: 'https://www.brewersfriend.com/mash-chemistry-and-brewing-water-calculator/',
    },
    {
      title: 'Brewer’s Friend, Brewing Water Basics: Putting It All Together',
      url: 'https://www.brewersfriend.com/2018/02/13/brewing-water-basics-putting-it-all-together/',
    },
    {
      title: 'CIAAW, Abridged Standard Atomic Weights',
      url: 'https://ciaaw.org/abridged-atomic-weights.htm',
    },
  ],
  inputs: {
    units: unitsField('L', 'gal'),
    volume: f.number({
      label: 'Total water treated',
      unit: 'L',
      min: 1,
      max: 10000,
      follows: us('gal', { min: 0.25, max: 2500 }),
    }),
    gypsum: salt('Gypsum'),
    calciumChloride: salt('Calcium chloride'),
    epsom: salt('Epsom salt'),
    bakingSoda: salt('Baking soda'),
    tableSalt: salt('Table salt (non-iodized)', true),
    magnesiumChloride: salt('Magnesium chloride', true),
    chlorideForm: f.choice({
      label: 'Calcium chloride form',
      default: 'dihydrate',
      advanced: true,
      options: { dihydrate: 'Dihydrate (flakes)', anhydrous: 'Anhydrous' },
    }),
    ca: source('ca'),
    mg: source('mg'),
    na: source('na'),
    cl: source('cl'),
    so4: source('so4'),
    hco3: source('hco3'),
    dilution: f.percent({
      label: 'Share of pure water',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
      help: 'Portion of the total made up with distilled or reverse osmosis water.',
    }),
  },
  outputs: {
    calcium: level('ca'),
    magnesium: level('mg'),
    sodium: level('na'),
    chloride: level('cl'),
    sulfate: level('so4'),
    bicarbonate: level('hco3'),
    ratio: f.optional(f.number({ label: 'Sulfate to chloride ratio', decimals: 2 })),
    alkalinity: f.number({ label: 'Alkalinity', unit: 'ppm as CaCO₃', decimals: 0 }),
    residualAlkalinity: f.number({
      label: 'Residual alkalinity',
      unit: 'ppm as CaCO₃',
      decimals: 0,
    }),
    profile: f.table({
      label: 'Mineral profile',
      columns: {
        ion: f.text({ label: 'Mineral' }),
        base: f.number({ label: 'Before salts', unit: 'ppm', decimals: 0 }),
        added: f.number({ label: 'From salts', unit: 'ppm', decimals: 0 }),
        result: f.number({ label: 'Result', unit: 'ppm', decimals: 0 }),
      },
    }),
  },
  compute: (i) => {
    const liters = i.units === 'us' ? i.volume * L_PER_GAL : i.volume;
    const doses: [string, number][] = [
      ['gypsum', i.gypsum],
      [i.chlorideForm === 'anhydrous' ? 'anhydrous' : 'calciumChloride', i.calciumChloride],
      ['epsom', i.epsom],
      ['magnesiumChloride', i.magnesiumChloride],
      ['tableSalt', i.tableSalt],
      ['bakingSoda', i.bakingSoda],
    ];
    const out = {} as Profile;
    const profile = IONS.map((ion) => {
      const base = i[ion] * (1 - i.dilution / 100);
      let added = 0;
      for (const [s, g] of doses) added += (g * (SALTS[s][ion] ?? 0)) / liters;
      out[ion] = base + added;
      return { ion: NAMES[ion], base, added, result: out[ion] };
    });
    const alkalinity = (out.hco3 * 50) / 61;
    return {
      calcium: out.ca,
      magnesium: out.mg,
      sodium: out.na,
      chloride: out.cl,
      sulfate: out.so4,
      bicarbonate: out.hco3,
      ratio: out.cl > 0 ? out.so4 / out.cl : null,
      alkalinity,
      residualAlkalinity: alkalinity - out.ca / 1.4 - out.mg / 1.7,
      profile,
    };
  },
  examples: [
    {
      title: 'Hoppy ale from pure water',
      inputs: { volume: 25, gypsum: 6, calciumChloride: 3 },
      outputs: {
        calcium: 88.58,
        chloride: 57.87,
        sulfate: 133.9,
        ratio: 2.31,
        residualAlkalinity: -63.27,
      },
      tolerance: 0.01,
    },
    {
      title: 'Gypsum in seven gallons',
      inputs: { units: 'us', volume: 7, gypsum: 7 },
      outputs: { calcium: 61.5, sulfate: 147.39, ratio: null },
      tolerance: 0.01,
    },
    {
      title: 'Hard tap water cut by half',
      inputs: {
        volume: 30,
        ca: 80,
        mg: 20,
        na: 30,
        cl: 50,
        so4: 60,
        hco3: 250,
        dilution: 50,
        epsom: 2,
        bakingSoda: 1,
        tableSalt: 1,
        magnesiumChloride: 2,
        calciumChloride: 2,
        chlorideForm: 'anhydrous',
      },
      outputs: {
        calcium: 64.08,
        magnesium: 24.54,
        sodium: 37.24,
        chloride: 111.06,
        sulfate: 55.98,
        bicarbonate: 149.21,
        alkalinity: 122.3,
        residualAlkalinity: 62.1,
      },
      tolerance: 0.01,
    },
  ],
});
