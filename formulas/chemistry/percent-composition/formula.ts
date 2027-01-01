import { defineFormula, f } from 'formulast';
import { CIAAW, element, formulaInput, molarMass, parseFormula } from '../_shared/chem';

export default defineFormula({
  title: 'Percent composition',
  summary: 'Breaks a chemical formula down into the percent by mass of each element.',
  about:
    'Percent composition is the mass one element contributes to a formula divided by the molar mass of the whole compound. It is the same for any pure sample, whatever its size. Give a sample mass to see how many grams of each element it holds. Atomic weights are the abridged IUPAC standard values.',
  tags: [
    'percent composition',
    'mass percent',
    'elemental composition',
    'mass fraction',
    'molar mass',
    'composition',
    'what is it made of',
  ],
  equation: '% element = (atoms × atomic weight) ÷ molar mass × 100',
  sources: [CIAAW],
  inputs: {
    formula: formulaInput(),
    sample: f.number({ label: 'Sample mass', unit: 'g', min: 0, max: 1e12, default: 100 }),
  },
  outputs: {
    largest: f.text({ label: 'Largest share by mass' }),
    molarMass: f.number({ label: 'Molar mass', unit: 'g/mol', decimals: 3 }),
    composition: f.table({
      label: 'Composition',
      columns: {
        symbol: f.text({ label: 'Symbol' }),
        name: f.text({ label: 'Element' }),
        atoms: f.number({ label: 'Atoms' }),
        percent: f.percent({ label: 'By mass', decimals: 2 }),
        grams: f.number({ label: 'In sample', unit: 'g' }),
      },
    }),
  },
  chart: { type: 'bar', table: 'composition', x: 'symbol', y: ['percent'], title: 'Share by mass' },
  compute: ({ formula, sample }) => {
    const atoms = parseFormula(formula);
    const M = molarMass(atoms);
    const composition = [...atoms].map(([symbol, n]) => {
      const e = element(symbol);
      const share = (e.mass * n) / M;
      return { symbol, name: e.name, atoms: n, percent: share * 100, grams: share * sample };
    });
    const top = composition.reduce((a, b) => (b.percent > a.percent ? b : a));
    return { largest: `${top.name}, ${top.percent.toFixed(1)}%`, molarMass: M, composition };
  },
  examples: [
    {
      title: 'Glucose',
      inputs: { formula: 'C6H12O6', sample: 50 },
      outputs: {
        composition: [
          { symbol: 'C', percent: 40.0, grams: 20.0 },
          { symbol: 'H', percent: 6.71 },
          { symbol: 'O', percent: 53.28 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'Water',
      inputs: { formula: 'H2O', sample: 100 },
      outputs: { largest: 'Oxygen, 88.8%', composition: [{ percent: 11.19 }, { percent: 88.81 }] },
      tolerance: 0.01,
    },
    {
      title: 'Chalk',
      inputs: { formula: 'CaCO3', sample: 100 },
      outputs: { composition: [{ percent: 40.04 }, { percent: 12.0 }, { percent: 47.96 }] },
      tolerance: 0.01,
    },
  ],
});
