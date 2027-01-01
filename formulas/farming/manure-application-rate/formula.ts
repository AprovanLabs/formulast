import { check, defineFormula, f } from 'formulast';

const byForm = (liquid: string, decimals?: number) => ({
  form: { liquid: { unit: liquid, ...(decimals === undefined ? {} : { decimals }) } },
});
const analysis = (label: string) =>
  f.number({ label, unit: 'lb/ton', min: 0, max: 500, follows: byForm('lb/1000 gal') });
const need = (label: string, help?: string) =>
  f.optional(f.number({ label, unit: 'lb/acre', min: 0, max: 1000, help }));
const out = (label: string) => f.number({ label, unit: 'lb/acre', decimals: 0 });
const balance = (label: string) =>
  f.optional(
    f.number({
      label: `${label} surplus or shortfall`,
      unit: 'lb/acre',
      decimals: 0,
      help: 'Negative means more fertilizer is needed.',
    }),
  );

export default defineFormula({
  title: 'Manure application rate',
  summary:
    'Finds how much manure per acre meets a crop’s nutrient need, and what else that rate supplies.',
  about:
    'Divides the crop’s need by the plant-available nutrient in each ton or thousand gallons of manure. Only part of the nitrogen is released in the first year: roughly 30 to 50% for cattle manure, 50 to 60% for poultry, and 90 to 100% for liquid swine manure. Some is also lost to the air, little when injected and 10 to 25% when left on the surface. Phosphate and potash are mostly 80 to 100% available. Basing the rate on nitrogen often oversupplies phosphorus, so the lowest-rate option stops at whichever need is met first. Leave a need blank to ignore it. Enter 0 when a soil test calls for none, as on fields already high in phosphorus, and any rate limited by that nutrient becomes zero. Use a lab analysis of your own manure.',
  caution: 'Check local nutrient management rules and setbacks before spreading manure.',
  tags: [
    'manure',
    'manure rate',
    'nutrient management',
    'fertilizer',
    'nitrogen',
    'phosphorus',
    'how much manure per acre',
    'soil',
  ],
  equation:
    'available N = total N × availability × share retained\nrate = crop need ÷ available nutrient per unit\napplied = rate × available nutrient per unit',
  sources: [
    {
      title: 'Iowa State University PMR 1003: Using Manure Nutrients for Crop Production',
      url: 'https://lib.dr.iastate.edu/extension_pubs/88',
    },
  ],
  inputs: {
    form: f.choice({
      label: 'Manure form',
      default: 'liquid',
      options: { liquid: 'Liquid', solid: 'Solid' },
    }),
    basis: f.choice({
      label: 'Base the rate on',
      default: 'n',
      options: { n: 'Nitrogen', p: 'Phosphate', k: 'Potash', low: 'Whichever need is met first' },
    }),
    n: analysis('Total nitrogen in manure'),
    p: analysis('Phosphate (P₂O₅) in manure'),
    k: analysis('Potash (K₂O) in manure'),
    nNeed: need(
      'Nitrogen the crop needs',
      'For each need, leave blank to ignore it or enter 0 if the crop needs none.',
    ),
    pNeed: need('Phosphate the crop needs'),
    kNeed: need('Potash the crop needs'),
    nAvail: f.percent({ label: 'Nitrogen available in year one', min: 1, max: 100 }),
    retained: f.percent({
      label: 'Nitrogen kept after spreading',
      min: 10,
      max: 100,
      default: 98,
      help: 'About 98% injected, 75 to 90% broadcast and left on the surface.',
    }),
    pAvail: f.percent({
      label: 'Phosphate available',
      min: 1,
      max: 100,
      default: 100,
      advanced: true,
    }),
    kAvail: f.percent({
      label: 'Potash available',
      min: 1,
      max: 100,
      default: 100,
      advanced: true,
    }),
    acres: f.optional(f.number({ label: 'Field size', unit: 'acres', min: 0.1, max: 1e6 })),
  },
  outputs: {
    rate: f.number({
      label: 'Application rate',
      unit: 'tons/acre',
      decimals: 2,
      follows: byForm('gal/acre', 0),
    }),
    limitedBy: f.text({ label: 'Rate set by' }),
    total: f.optional(
      f.number({
        label: 'Total for the field',
        unit: 'tons',
        decimals: 1,
        follows: byForm('gal', 0),
      }),
    ),
    nApplied: out('Available nitrogen applied'),
    pApplied: out('Available phosphate applied'),
    kApplied: out('Available potash applied'),
    nBalance: balance('Nitrogen'),
    pBalance: balance('Phosphate'),
    kBalance: balance('Potash'),
  },
  compute: (i) => {
    const avail = [
      (i.n * i.nAvail * i.retained) / 1e4,
      (i.p * i.pAvail) / 100,
      (i.k * i.kAvail) / 100,
    ];
    const needs = [i.nNeed, i.pNeed, i.kNeed];
    const names = ['Nitrogen', 'Phosphate', 'Potash'];
    const keys = ['n', 'p', 'k'];
    const ratio = (j: number) => (needs[j] ? needs[j] / avail[j] : 0);
    let at = keys.indexOf(i.basis);
    if (at >= 0) {
      check(
        needs[at] !== null,
        `Enter the crop’s ${names[at].toLowerCase()} need.`,
        `${keys[at]}Need`,
      );
      check(
        avail[at] > 0 || needs[at] === 0,
        `The manure has no ${names[at].toLowerCase()} to supply.`,
        keys[at],
      );
    } else {
      for (let j = 0; j < 3; j++)
        if (needs[j] !== null && avail[j] > 0 && (at < 0 || ratio(j) < ratio(at))) at = j;
      check(at >= 0, 'Enter at least one crop need that this manure can supply.', 'nNeed');
    }
    const r = ratio(at);
    const scale = i.form === 'liquid' ? 1000 : 1;
    const [n, p, k] = avail.map((a) => a * r);
    const [nb, pb, kb] = needs.map((v, j) => (v === null ? null : avail[j] * r - v));
    return {
      rate: r * scale,
      limitedBy: r === 0 ? `${names[at]}: the crop needs none` : names[at],
      total: i.acres === null ? null : r * scale * i.acres,
      nApplied: n,
      pApplied: p,
      kApplied: k,
      nBalance: nb,
      pBalance: pb,
      kBalance: kb,
    };
  },
  examples: [
    {
      title: 'Injected swine manure for corn',
      inputs: { n: 40, p: 25, k: 35, nNeed: 150, pNeed: 60, kNeed: 50, nAvail: 100, acres: 80 },
      outputs: {
        rate: 3826.530612,
        nApplied: 150,
        nBalance: 0,
        pApplied: 95.66326531,
        pBalance: 35.66326531,
        kApplied: 133.9285714,
        kBalance: 83.92857143,
        total: 306122.449,
      },
    },
    {
      title: 'Poultry manure on a phosphorus basis',
      inputs: {
        form: 'solid',
        basis: 'p',
        n: 72,
        p: 69,
        k: 54,
        nNeed: 150,
        pNeed: 120,
        kNeed: 175,
        nAvail: 60,
        retained: 80,
      },
      outputs: {
        rate: 1.739130435,
        nApplied: 60.10434783,
        nBalance: -89.89565217,
        pApplied: 120,
        pBalance: 0,
        kApplied: 93.91304348,
        kBalance: -81.08695652,
      },
    },
    {
      title: 'Dairy manure stopping at the first need',
      inputs: {
        form: 'solid',
        basis: 'low',
        n: 10,
        p: 5,
        k: 9,
        nNeed: 140,
        pNeed: 50,
        kNeed: 120,
        nAvail: 40,
        retained: 95,
        pAvail: 80,
        kAvail: 90,
      },
      outputs: {
        rate: 12.5,
        nApplied: 47.5,
        nBalance: -92.5,
        pApplied: 50,
        pBalance: 0,
        kApplied: 101.25,
        kBalance: -18.75,
        limitedBy: 'Phosphate',
      },
    },
    {
      title: 'Rate set by potash',
      inputs: { form: 'solid', basis: 'k', n: 12, p: 8, k: 14, kNeed: 100, nAvail: 40 },
      outputs: {
        rate: 7.142857143,
        nApplied: 33.6,
        pApplied: 57.14285714,
        kApplied: 100,
        kBalance: 0,
      },
    },
    {
      title: 'High-phosphorus field that needs none',
      inputs: { basis: 'low', n: 40, p: 25, k: 35, nNeed: 150, pNeed: 0, nAvail: 100 },
      outputs: {
        rate: 0,
        limitedBy: 'Phosphate: the crop needs none',
        pApplied: 0,
        pBalance: 0,
        nBalance: -150,
      },
    },
    {
      title: 'Blank phosphate need is ignored',
      inputs: { basis: 'low', n: 40, p: 25, k: 35, nNeed: 150, nAvail: 100 },
      outputs: { rate: 3826.530612, limitedBy: 'Nitrogen', pBalance: null },
    },
  ],
  refusals: [{ inputs: { n: 40, p: 25, k: 35, nAvail: 90 }, message: 'nitrogen need' }],
});
