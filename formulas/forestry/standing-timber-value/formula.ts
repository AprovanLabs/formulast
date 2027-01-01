import { defineFormula, f, sum } from 'formulast';
import { FNR, type Rule, ruleChoice } from '../_shared/common';

/** Wiant's fits to the Mesavage and Girard tables, form class 78. */
const VOLUME: Record<Rule, (d: number, l: number) => number> = {
  doyle: (d, l) =>
    0.55743 * l * l +
    41.51275 * l -
    29.37337 +
    (2.78043 - 0.04516 * l * l - 8.77272 * l) * d +
    (0.04177 - 0.01578 * l * l + 0.59042 * l) * d * d,
  scribner: (d, l) =>
    17.53508 * l -
    0.59242 * l * l -
    22.50365 +
    (3.02988 - 0.02302 * l * l - 4.34381 * l) * d +
    (0.51593 * l - 0.02035 * l * l - 0.01969) * d * d,
  international: (d, l) =>
    1.52968 * l * l +
    9.58615 * l -
    13.35212 +
    (1.7962 - 0.27465 * l * l - 2.59995 * l) * d +
    (0.04482 - 0.00961 * l * l + 0.45997 * l) * d * d,
};

export default defineFormula({
  title: 'Standing timber value',
  summary:
    'Estimates the board feet and stumpage value of a timber stand from a sample of measured trees.',
  about:
    'Tally the sawtimber trees on one or more sample plots and enter their combined area. For a full count of a small tract, make the sample area equal the stand area. Each tree’s volume comes from its diameter at breast height and its merchantable height in 16-foot logs, using equations fitted to the Mesavage and Girard tables for form class 78. Most fitted values land within a few percent of the tables. Each point of form class moves volume about 3%. Local tables can differ, and grade, access, and the market move stumpage prices widely, so have a forester cruise timber before a sale.',
  tags: [
    'timber value',
    'stumpage',
    'timber cruise',
    'board feet',
    'what is my timber worth',
    'timber',
    'forest inventory',
    'sawtimber',
  ],
  equation:
    'tree volume = a(L) + b(L)D + c(L)D² (Wiant 1986)\nvolume per acre = Σ tree volume × (1 − cull) ÷ sample acres\nvalue = volume per acre × price ÷ 1000 × stand acres',
  sources: [
    FNR,
    {
      title:
        'Wiant, H. V. (1986). Formulas for Mesavage and Girard’s volume tables. Northern Journal of Applied Forestry 3:124',
    },
  ],
  inputs: {
    rule: ruleChoice(),
    trees: f.table({
      label: 'Trees in the sample',
      min: 1,
      max: 200,
      columns: {
        name: f.text({ label: 'Species or group', maxLength: 40, default: 'Trees' }),
        dbh: f.number({ label: 'Diameter', unit: 'in', min: 10, max: 40 }),
        logs: f.number({ label: '16 ft logs', min: 1, max: 6, step: 0.5 }),
        count: f.integer({ label: 'Count', min: 1, max: 100000, default: 1 }),
        price: f.money({ label: 'Price per 1,000 bd ft', min: 0, max: 100000 }),
      },
    }),
    sample: f.number({
      label: 'Area sampled',
      unit: 'acres',
      min: 0.01,
      max: 100000,
      help: 'All plots together. Five fifth-acre plots make 1 acre.',
    }),
    area: f.number({ label: 'Stand area', unit: 'acres', min: 0.01, max: 100000 }),
    cull: f.percent({ label: 'Deduction for defect', min: 0, max: 90, default: 0 }),
    formClass: f.number({
      label: 'Girard form class',
      min: 65,
      max: 90,
      default: 78,
      advanced: true,
    }),
  },
  outputs: {
    total: f.money({ label: 'Stumpage value of the stand' }),
    perAcre: f.money({ label: 'Value per acre' }),
    totalVolume: f.number({ label: 'Volume in the stand', unit: 'bd ft', decimals: 0 }),
    volumePerAcre: f.number({ label: 'Volume per acre', unit: 'bd ft/acre', decimals: 0 }),
    treesPerAcre: f.number({ label: 'Trees per acre', decimals: 1 }),
    perTree: f.number({ label: 'Average volume per tree', unit: 'bd ft', decimals: 0 }),
    avgPrice: f.money({ label: 'Average price per 1,000 bd ft' }),
    groups: f.table({
      label: 'By species or group',
      columns: {
        name: f.text({ label: 'Group' }),
        volume: f.number({ label: 'Volume', unit: 'bd ft/acre', decimals: 0 }),
        value: f.money({ label: 'Value per acre' }),
        stand: f.money({ label: 'Stand value' }),
      },
    }),
  },
  compute: ({ rule, trees, sample, area, cull, formClass }) => {
    const k = ((1 - cull / 100) * (1 + 0.03 * (formClass - 78))) / sample;
    const groups = new Map<
      string,
      { name: string; volume: number; value: number; stand: number }
    >();
    for (const t of trees) {
      const name = t.name.trim() || 'Trees';
      const g = groups.get(name) ?? { name, volume: 0, value: 0, stand: 0 };
      const v = VOLUME[rule](t.dbh, t.logs) * t.count * k;
      g.volume += v;
      g.value += (v * t.price) / 1000;
      g.stand = g.value * area;
      groups.set(name, g);
    }
    const list = [...groups.values()];
    const volumePerAcre = sum(list.map((g) => g.volume));
    const perAcre = sum(list.map((g) => g.value));
    const treesPerAcre = sum(trees.map((t) => t.count)) / sample;
    return {
      total: perAcre * area,
      perAcre,
      totalVolume: volumePerAcre * area,
      volumePerAcre,
      treesPerAcre,
      perTree: volumePerAcre / treesPerAcre,
      avgPrice: (perAcre / volumePerAcre) * 1000,
      groups: list,
    };
  },
  examples: [
    {
      title: 'Mixed hardwood cruise',
      inputs: {
        trees: [
          { name: 'Red oak', dbh: 18, logs: 2, count: 3, price: 450 },
          { name: 'Red oak', dbh: 22, logs: 2.5, count: 2, price: 450 },
          { name: 'Yellow-poplar', dbh: 16, logs: 1.5, count: 4, price: 200 },
          { name: 'Black walnut', dbh: 24, logs: 3, count: 1, price: 1200 },
        ],
        sample: 0.5,
        area: 40,
        cull: 10,
      },
      outputs: {
        total: 85276.93354,
        perAcre: 2131.923339,
        volumePerAcre: 3652.700859,
        totalVolume: 146108.0344,
        treesPerAcre: 20,
        perTree: 182.6350429,
        avgPrice: 583.6567025,
      },
    },
    {
      title: 'One tree against the Doyle table',
      inputs: { trees: [{ dbh: 20, logs: 2, price: 1000 }], sample: 1, area: 1 },
      outputs: { perTree: 225, total: 225 },
      tolerance: 5,
    },
    {
      title: 'One tree against the Scribner table',
      inputs: { rule: 'scribner', trees: [{ dbh: 20, logs: 2, price: 1000 }], sample: 1, area: 1 },
      outputs: { perTree: 270 },
      tolerance: 6,
    },
    {
      title: 'One tree against the International table',
      inputs: {
        rule: 'international',
        trees: [{ dbh: 20, logs: 2, price: 1000 }],
        sample: 1,
        area: 1,
      },
      outputs: { perTree: 296 },
      tolerance: 6,
    },
    {
      title: 'Pine with a higher form class',
      inputs: {
        rule: 'scribner',
        trees: [{ name: 'Pine', dbh: 14, logs: 2.5, count: 20, price: 250 }],
        sample: 0.4,
        area: 25,
        formClass: 80,
      },
      outputs: {
        total: 43069.07697,
        perAcre: 1722.763079,
        volumePerAcre: 6891.052315,
        totalVolume: 172276.3079,
        treesPerAcre: 50,
        perTree: 137.8210463,
        avgPrice: 250,
      },
    },
  ],
});
