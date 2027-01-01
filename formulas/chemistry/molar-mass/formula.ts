import { defineFormula, f, sum } from 'formulast';
import { CIAAW, element, formulaInput, molarMass, NA, parseFormula } from '../_shared/chem';

export default defineFormula({
  title: 'Molar mass',
  summary:
    'Reads a chemical formula and adds up the mass of one mole, with a breakdown by element.',
  about:
    'Type a formula with standard capitalization. Brackets such as Ca(OH)2 and hydrates such as MgSO4·7H2O or MgSO4.7H2O are understood. Atomic weights are the abridged IUPAC standard values for natural isotopic mixtures, covering the elements up to bismuth that have one. Add a sample mass to convert it to moles and particles.',
  tags: [
    'molar mass',
    'molecular weight',
    'molecular mass',
    'formula weight',
    'moles',
    'grams to moles',
    'avogadro',
    'what is the molar mass',
  ],
  equation: 'M = Σ (atoms × atomic weight)\nn = m ÷ M\nparticles = n × 6.02214076 × 10²³',
  sources: [CIAAW],
  inputs: {
    formula: formulaInput(),
    sample: f.optional(f.number({ label: 'Sample mass', unit: 'g', min: 0, max: 1e12 })),
  },
  outputs: {
    molarMass: f.number({ label: 'Molar mass', unit: 'g/mol', decimals: 3 }),
    atoms: f.number({ label: 'Atoms per formula unit' }),
    moles: f.optional(f.number({ label: 'Amount in sample', unit: 'mol' })),
    particles: f.optional(f.number({ label: 'Molecules or formula units in sample' })),
    breakdown: f.table({
      label: 'Breakdown',
      columns: {
        element: f.text({ label: 'Element' }),
        count: f.number({ label: 'Atoms' }),
        mass: f.number({ label: 'Mass', unit: 'g/mol', decimals: 3 }),
      },
    }),
  },
  compute: ({ formula, sample }) => {
    const atoms = parseFormula(formula);
    const M = molarMass(atoms);
    const moles = sample === null ? null : sample / M;
    return {
      molarMass: M,
      atoms: sum([...atoms.values()]),
      moles,
      particles: moles === null ? null : moles * NA,
      breakdown: [...atoms].map(([s, count]) => ({
        element: `${element(s).name} (${s})`,
        count,
        mass: element(s).mass * count,
      })),
    };
  },
  examples: [
    {
      title: 'Table sugar',
      inputs: { formula: 'C12H22O11', sample: 10 },
      outputs: { molarMass: 342.297, atoms: 45 },
      tolerance: 0.005,
    },
    {
      title: 'Water',
      inputs: { formula: 'H2O', sample: 18.015 },
      outputs: { molarMass: 18.015, moles: 1 },
      tolerance: 0.001,
    },
    {
      title: 'Table salt',
      inputs: { formula: 'NaCl', sample: 10 },
      outputs: { molarMass: 58.44, moles: 0.171116 },
      tolerance: 0.001,
    },
    {
      title: 'Brackets in slaked lime',
      inputs: { formula: 'Ca(OH)2', sample: null },
      outputs: { molarMass: 74.092, atoms: 5 },
      tolerance: 0.002,
    },
    {
      title: 'Epsom salt hydrate',
      inputs: { formula: 'MgSO4·7H2O', sample: null },
      outputs: { molarMass: 246.466, atoms: 27 },
      tolerance: 0.01,
    },
  ],
  refusals: [
    { inputs: { formula: 'nacl' }, message: 'capital' },
    { inputs: { formula: 'Ca(OH2' }, message: 'never closed' },
    { inputs: { formula: 'Xx2' }, message: 'not an element' },
  ],
});
