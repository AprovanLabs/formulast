import { check, defineFormula, f, sum } from 'formulast';
import { choices, unitSystem } from '../_shared/common';
import { NAOH_PER_KOH, OILS } from './oils';

const u = unitSystem('metric', { metric: 'g', imperial: 'oz' });
const W = { metric: 'g', imperial: 'oz' };
const koh = (v: number) => ({ lye: { koh: { default: v } } });

export default defineFormula({
  title: 'Soap recipe',
  summary: 'Works out the lye and water for a blend of soap oils at a chosen superfat.',
  about:
    'Each oil needs a set amount of lye to turn into soap. This uses the midpoint of each oil’s published saponification range, converts it from KOH to NaOH by molar mass, takes off the superfat, and adds extra for impure lye. Use NaOH for bars and KOH for liquid soap paste; the water shown for KOH is for cooking the paste, before dilution. Defaults follow the lye: 5% superfat and a 33% solution for NaOH, 3% superfat, 90% purity, and a 25% solution for KOH. Lye concentration counts the lye as weighed. Natural oils vary by a few percent, so enter your supplier’s value when you have it.',
  tags: [
    'lye calculator',
    'saponification',
    'sap value',
    'superfat',
    'cold process soap',
    'liquid soap',
    'sodium hydroxide',
    'potassium hydroxide',
    'how much lye for soap',
  ],
  equation:
    'pure KOH = Σ oil weight × saponification value ÷ 1000\npure NaOH = pure KOH × 39.997 ÷ 56.106\nlye to weigh = pure lye × (1 − superfat) ÷ purity\nwater = lye × (1 − concentration) ÷ concentration',
  sources: [
    {
      title: 'Codex Alimentarius CXS 210-1999, Standard for Named Vegetable Oils, Table A2',
      url: 'https://openknowledge.fao.org/server/api/core/bitstreams/7a9ffb73-b5a9-4fbb-b2e4-3fe30a094ee2/content',
    },
    {
      title: 'Codex Alimentarius CXS 211-1999, Standard for Named Animal Fats',
      url: 'https://www.fao.org/input/download/standards/337/CXS_211e_2015.pdf',
    },
    {
      title: 'Saponification value (olive oil, shea and cocoa butter), Wikipedia',
      url: 'https://en.wikipedia.org/wiki/Saponification_value',
    },
    {
      title: 'APC Pure, Castor Oil BP specification',
      url: 'https://apcpure.com/product/castor-oil-bp',
    },
    {
      title: 'Soapy Stuff, Liquid soap recipes (KOH purity and concentration)',
      url: 'https://classicbells.com/soap/liquidSoapRecipes.asp',
    },
    { title: 'SoapCalc, How to use SoapCalc', url: 'https://soapcalc.net/helptext' },
  ],
  caution:
    'Lye causes severe burns and blindness. Wear goggles and gloves, add lye to water, and weigh everything. Check the result with a second lye calculator before making soap. Acids such as citric acid use up extra lye.',
  inputs: {
    units: u.input,
    oils: f.table({
      label: 'Oils',
      min: 1,
      max: 20,
      help: 'Optional supplier SAP in mg KOH per g (needed for a custom oil). Multiply a KOH value like 0.190 by 1000, or a NaOH value like 0.135 by 1403.',
      columns: {
        oil: f.choice({ label: 'Oil', options: choices(OILS, 'Custom oil') }),
        weight: u.num('Weight', { metric: ['g', 1, 100000], imperial: ['oz', 0.1, 3500] }),
        sap: f.optional(
          f.number({
            label: 'SAP',
            unit: 'mg KOH/g',
            min: 40,
            max: 400,
            help: 'Saponification value in mg KOH per g. Multiply a KOH value such as 0.190 by 1000, or a NaOH value such as 0.135 by 1403.',
          }),
        ),
      },
    }),
    lye: f.choice({
      label: 'Lye',
      default: 'naoh',
      options: { naoh: 'NaOH, sodium hydroxide (bars)', koh: 'KOH, potassium hydroxide (liquid)' },
    }),
    superfat: f.percent({
      label: 'Superfat',
      min: 0,
      max: 25,
      default: 5,
      follows: koh(3),
      help: 'Share of the lye held back, leaving that share of oil unsaponified.',
    }),
    purity: f.percent({
      label: 'Lye purity',
      min: 80,
      max: 100,
      default: 100,
      follows: koh(90),
      help: 'From the label. Most KOH sold for soap is about 90% pure.',
    }),
    waterBy: f.choice({
      label: 'Set water by',
      default: 'concentration',
      options: {
        concentration: 'Lye concentration',
        ratio: 'Water to lye ratio',
        oils: 'Percent of oil weight',
      },
    }),
    concentration: f.percent({
      label: 'Lye concentration',
      min: 10,
      max: 50,
      default: 33,
      when: { waterBy: 'concentration' },
      follows: koh(25),
      help: 'Lye as a share of the lye and water together.',
    }),
    ratio: f.number({
      label: 'Parts water per part lye',
      min: 1,
      max: 9,
      default: 2,
      when: { waterBy: 'ratio' },
      follows: koh(3),
      help: 'Enter 2 for a 2:1 water to lye ratio.',
    }),
    waterShare: f.percent({
      label: 'Water as share of oils',
      min: 15,
      max: 100,
      default: 38,
      when: { waterBy: 'oils' },
    }),
    fragrance: f.percent({
      label: 'Fragrance',
      min: 0,
      max: 10,
      default: 0,
      advanced: true,
      help: 'Fragrance or essential oil as a share of the oil weight. Check the supplier’s safe limit.',
    }),
  },
  outputs: {
    lyeWeight: u.out('Lye to weigh', W, { help: 'Adjusted for superfat and purity.' }),
    lyeType: f.text({ label: 'Lye type' }),
    water: u.out('Water', W),
    solution: f.percent({ label: 'Lye concentration of solution', decimals: 1 }),
    fragranceWeight: u.maybeOut('Fragrance oil', W),
    oilWeight: u.out('Total oils', W),
    batch: u.out('Batch weight', W),
    note: f.optional(f.text({ label: 'Note' })),
    breakdown: f.table({
      label: 'Oils in the recipe',
      columns: {
        oil: f.text({ label: 'Oil' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
        sap: f.number({ label: 'SAP used', unit: 'mg KOH/g', decimals: 1 }),
        lye: u.out('Lye', W),
      },
    }),
  },
  compute: (i) => {
    const factor =
      ((i.lye === 'naoh' ? NAOH_PER_KOH : 1) * (1 - i.superfat / 100)) / (i.purity / 100);
    const total = sum(i.oils.map((o) => o.weight));
    const rows = i.oils.map((o, n) => {
      let name = 'Custom oil';
      let sap = o.sap;
      if (o.oil !== 'custom') {
        const [label, lo, hi] = OILS[o.oil];
        name = label;
        check(
          sap === null || (sap >= lo * 0.85 && sap <= hi * 1.15),
          `The supplier SAP in row ${n + 1} is far from the usual ${lo}–${hi} mg KOH/g for ${label.toLowerCase()}. Enter the KOH value in mg per g; multiply a NaOH value such as 0.135 by 1403.`,
          'oils',
        );
        sap ??= (lo + hi) / 2;
      }
      check(
        sap !== null,
        `Enter the supplier SAP value for the custom oil in row ${n + 1}.`,
        'oils',
      );
      return {
        oil: name,
        share: (o.weight / total) * 100,
        sap,
        lye: ((o.weight * sap) / 1000) * factor,
      };
    });
    const lye = sum(rows.map((r) => r.lye));
    const c = i.concentration / 100;
    const water =
      i.waterBy === 'concentration'
        ? (lye * (1 - c)) / c
        : i.waterBy === 'ratio'
          ? lye * i.ratio
          : (total * i.waterShare) / 100;
    const solution = (lye / (lye + water)) * 100;
    check(
      solution <= 50 + 1e-9,
      'That is too little water to dissolve the lye reliably. Add more water so the lye is at most 50% of the solution.',
      'waterShare',
    );
    const fragrance = (total * i.fragrance) / 100;
    const notes: string[] = [];
    if (i.lye === 'naoh' && solution > 40 + 1e-9)
      notes.push('Above 40% lye concentration, saponification may not finish.');
    if (i.lye === 'naoh' && i.superfat < 3)
      notes.push('A superfat under 3% leaves little room for natural variation in oils.');
    if (i.lye === 'koh' && i.superfat > 3)
      notes.push('Liquid soap with more than 3% superfat may turn cloudy or separate.');
    return {
      lyeWeight: lye,
      lyeType: `${i.lye === 'naoh' ? 'Sodium hydroxide (NaOH)' : 'Potassium hydroxide (KOH)'}, ${i.purity}% pure`,
      water,
      solution,
      fragranceWeight: fragrance > 0 ? fragrance : null,
      oilWeight: total,
      batch: total + lye + water + fragrance,
      note: notes.length ? notes.join(' ') : null,
      breakdown: rows,
    };
  },
  examples: [
    {
      title: '1 kg everyday bar soap',
      inputs: {
        oils: [
          { oil: 'olive', weight: 400 },
          { oil: 'coconut', weight: 250 },
          { oil: 'palm', weight: 250 },
          { oil: 'castor', weight: 50 },
          { oil: 'shea', weight: 50 },
        ],
        fragrance: 3,
      },
      outputs: {
        lyeWeight: 140.916426,
        water: 286.103046,
        fragranceWeight: 30,
        batch: 1457.019472,
      },
      tolerance: 0.00001,
    },
    {
      title: 'Castile soap with full water',
      inputs: { oils: [{ oil: 'olive', weight: 1000 }], waterBy: 'oils' },
      outputs: { lyeWeight: 128.675338, water: 380, solution: 25.296162 },
      tolerance: 0.00001,
    },
    {
      title: 'Liquid soap paste with KOH',
      inputs: {
        lye: 'koh',
        oils: [
          { oil: 'coconut', weight: 300 },
          { oil: 'olive', weight: 500 },
          { oil: 'sunflower', weight: 200 },
        ],
      },
      outputs: { lyeWeight: 226.387222, water: 679.161667, solution: 25 },
      tolerance: 0.00001,
    },
    {
      title: 'Tallow bars in ounces, 2:1 water',
      inputs: {
        units: 'imperial',
        oils: [
          { oil: 'tallow', weight: 20 },
          { oil: 'coconut', weight: 8 },
          { oil: 'olive', weight: 4 },
        ],
        superfat: 8,
        waterBy: 'ratio',
      },
      outputs: { lyeWeight: 4.415197, water: 8.830393, batch: 45.24559 },
      tolerance: 0.00001,
    },
    {
      title: 'Custom oil with 85% KOH',
      inputs: {
        lye: 'koh',
        oils: [
          { oil: 'olive', weight: 500 },
          { oil: 'custom', weight: 500, sap: 325 },
        ],
        superfat: 0,
        purity: 85,
        concentration: 30,
      },
      outputs: { lyeWeight: 302.941176, water: 706.862745 },
      tolerance: 0.00001,
    },
  ],
  refusals: [
    { inputs: { oils: [{ oil: 'olive', weight: 500, sap: 135 }] }, message: 'far from' },
    { inputs: { oils: [{ oil: 'custom', weight: 500 }] }, message: 'supplier SAP' },
    {
      inputs: { oils: [{ oil: 'coconut', weight: 500 }], waterBy: 'oils', waterShare: 15 },
      message: 'too little water',
    },
  ],
});
