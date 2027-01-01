import { check, defineFormula, f } from 'formulast';
import { KG_PER_LB, length, MM_PER_IN, unitsInput } from '../_shared/press';

// Basic sheet size in inches and sheets per basis ream.
const GRADES = {
  bond: { name: 'Bond, writing, ledger (17 × 22 in)', w: 17, h: 22, n: 500 },
  text: { name: 'Text, book, offset (25 × 38 in)', w: 25, h: 38, n: 500 },
  cover: { name: 'Cover (20 × 26 in)', w: 20, h: 26, n: 500 },
  index: { name: 'Index bristol (25.5 × 30.5 in)', w: 25.5, h: 30.5, n: 500 },
  bristol: { name: 'Bristol (22.5 × 28.5 in)', w: 22.5, h: 28.5, n: 500 },
  tag: { name: 'Tag, newsprint (24 × 36 in)', w: 24, h: 36, n: 500 },
  board: { name: 'Paperboard (per 1,000 ft²)', w: 12, h: 12, n: 1000 },
};
type Grade = keyof typeof GRADES;
const KEYS = Object.keys(GRADES) as Grade[];
const SQIN = (MM_PER_IN / 1000) ** 2;
/** g/m² in one pound of basis weight. */
const factor = (g: Grade) => (KG_PER_LB * 1000) / (GRADES[g].w * GRADES[g].h * SQIN * GRADES[g].n);

export default defineFormula({
  title: 'Paper weight',
  summary: 'Converts between gsm and US basis weights and weighs a ream or a print job.',
  about:
    'A US basis weight is the pounds in 500 uncut sheets of a size that depends on the grade, so 80 lb text is much lighter than 80 lb cover. Grams per square meter (gsm) compares any two papers directly. Give the weight either way to see every equivalent and the weight of your cut sheets. M weight is the pounds in 1,000 cut sheets, the figure paper merchants quote. Mills commonly allow about 5% either side of the nominal weight.',
  tags: [
    'gsm to lb',
    'basis weight',
    'grammage',
    'paper weight conversion',
    'm weight',
    'cardstock',
    'how much does a ream weigh',
    'text vs cover',
  ],
  equation:
    'gsm = basis weight (lb) × 453.592 ÷ (basis sheets × sheet area in m²)\nsheet weight (g) = gsm × sheet area in m²\nM weight = weight of 1,000 sheets in lb',
  sources: [
    {
      title: 'Xerox: Convert paper weight from pounds to gsm',
      url: 'https://www.support.xerox.com/en-us/article/KB0328426',
    },
    { title: 'Grammage and basis weight', url: 'https://en.wikipedia.org/wiki/Grammage' },
  ],
  inputs: {
    gsm: f.optional(f.number({ label: 'Grammage', unit: 'g/m²', min: 5, max: 2000 })),
    basis: f.optional(f.number({ label: 'Or US basis weight', unit: 'lb', min: 2, max: 1000 })),
    grade: f.choice({
      label: 'Grade of the basis weight',
      default: 'bond',
      options: Object.fromEntries(KEYS.map((k) => [k, GRADES[k].name])) as Record<Grade, string>,
    }),
    units: unitsInput(),
    sheetWidth: length('Sheet width', [1, 100, 8.5], [20, 2500, 210]),
    sheetHeight: length('Sheet height', [1, 100, 11], [20, 2500, 297]),
    sheets: f.integer({ label: 'Number of sheets', min: 1, max: 10_000_000, default: 500 }),
  },
  solve: { inputs: ['gsm', 'basis'], count: 1 },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Lead' }),
    grammage: f.number({ label: 'Grammage', unit: 'g/m²', decimals: 1 }),
    basisOut: f.number({ label: 'Basis weight in this grade', unit: 'lb', decimals: 1 }),
    totalLb: f.number({ label: 'Weight of all sheets', unit: 'lb' }),
    totalKg: f.number({ label: 'Weight of all sheets in kg', unit: 'kg' }),
    perSheet: f.number({ label: 'One sheet', unit: 'g' }),
    mWeight: f.number({ label: 'M weight (1,000 sheets)', unit: 'lb', decimals: 2 }),
    equivalents: f.table({
      label: 'Equivalent basis weights',
      columns: {
        gradeName: f.text({ label: 'Grade' }),
        lb: f.number({ label: 'Basis weight', unit: 'lb', decimals: 1 }),
      },
    }),
  },
  compute: (i) => {
    check(
      (i.gsm === null) !== (i.basis === null),
      'Enter either the grammage or the basis weight.',
      'gsm',
    );
    const k = factor(i.grade);
    const g = i.gsm ?? i.basis! * k;
    const m = i.units === 'metric' ? 0.001 : MM_PER_IN / 1000;
    const perSheet = g * i.sheetWidth * m * i.sheetHeight * m;
    const kg = (perSheet * i.sheets) / 1000;
    return {
      lead: i.gsm === null ? 'grammage' : 'basisOut',
      grammage: g,
      basisOut: g / k,
      totalLb: kg / KG_PER_LB,
      totalKg: kg,
      perSheet,
      mWeight: perSheet / KG_PER_LB,
      equivalents: KEYS.map((x) => ({ gradeName: GRADES[x].name, lb: g / factor(x) })),
    };
  },
  examples: [
    {
      title: 'Ream of 20 lb copy paper',
      inputs: { basis: 20 },
      outputs: { grammage: 75.1946, totalLb: 5, mWeight: 10, perSheet: 4.5359237 },
      tolerance: 0.001,
    },
    {
      title: '80 gsm A4 as bond',
      inputs: { gsm: 80, units: 'metric' },
      outputs: { lead: 'basisOut', basisOut: 21.278124, totalKg: 2.4948, perSheet: 4.9896 },
      tolerance: 0.001,
    },
    {
      title: 'Xerox example: 90 lb offset',
      inputs: { basis: 90, grade: 'text', sheetWidth: 25, sheetHeight: 38, sheets: 2500 },
      outputs: { grammage: 133.218, totalLb: 450, mWeight: 180 },
      tolerance: 0.01,
    },
    {
      title: '80 lb cover',
      inputs: { basis: 80, grade: 'cover' },
      outputs: { grammage: 216.329, mWeight: 28.769231 },
      tolerance: 0.001,
    },
    {
      title: '110 lb index',
      inputs: { basis: 110, grade: 'index' },
      outputs: { grammage: 198.875333 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { gsm: 80, basis: 20 }, message: 'either' }],
});
