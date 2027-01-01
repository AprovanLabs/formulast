import { check, defineFormula, f, gcd, sum } from 'formulast';
import { CIAAW, element, subscript } from '../_shared/chem';

/** Hill order: carbon, hydrogen, then alphabetical; all alphabetical without carbon. */
function hill(symbols: string[]) {
  const rank = (s: string) => (symbols.includes('C') ? (s === 'C' ? 0 : s === 'H' ? 1 : 2) : 2);
  return symbols.slice().sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
}

export default defineFormula({
  title: 'Empirical formula',
  summary: 'Turns the mass or percent of each element into the simplest whole-number formula.',
  about:
    'List each element with its mass in grams or its percent by mass. Each amount is converted to moles, divided by the smallest, and scaled up until every ratio is close to a whole number. Add the compound’s molar mass to get the molecular formula as well. The result is written in Hill order. Noisy measurements can lead to the wrong multiple, and large molecules such as table sugar need a tighter tolerance.',
  tags: [
    'empirical formula',
    'molecular formula',
    'simplest formula',
    'mole ratio',
    'percent composition',
    'composition',
    'what is the simplest formula',
  ],
  equation:
    'moles = mass ÷ atomic weight\nratio = moles ÷ smallest moles\nn = molar mass ÷ empirical mass',
  sources: [CIAAW],
  inputs: {
    parts: f.table({
      label: 'Composition',
      min: 2,
      max: 10,
      columns: {
        element: f.text({ label: 'Element symbol', maxLength: 4 }),
        amount: f.number({ label: 'Mass (g or %)', min: 1e-6, max: 1e9 }),
      },
    }),
    molarMass: f.optional(
      f.number({ label: 'Molar mass of compound', unit: 'g/mol', min: 1, max: 1e6 }),
    ),
    tolerance: f.number({
      label: 'Rounding tolerance',
      min: 0.01,
      max: 0.3,
      step: 0.01,
      default: 0.1,
      advanced: true,
      help: 'How far a ratio may sit from a whole number.',
    }),
  },
  outputs: {
    empirical: f.text({ label: 'Empirical formula' }),
    empiricalMass: f.number({ label: 'Empirical formula mass', unit: 'g/mol', decimals: 2 }),
    molecular: f.optional(f.text({ label: 'Molecular formula' })),
    multiple: f.optional(f.integer({ label: 'Empirical units per molecule' })),
    ratios: f.table({
      label: 'Working',
      columns: {
        element: f.text({ label: 'Element' }),
        moles: f.number({ label: 'Moles', unit: 'mol' }),
        ratio: f.number({ label: 'Ratio', decimals: 3 }),
        atoms: f.integer({ label: 'Atoms' }),
      },
    }),
  },
  compute: ({ parts, molarMass, tolerance }) => {
    const rows = parts.map((p) => {
      const symbol = p.element.trim();
      const { mass } = element(symbol, 'parts');
      return { symbol, mass, moles: p.amount / mass };
    });
    check(
      new Set(rows.map((r) => r.symbol)).size === rows.length,
      'List each element only once.',
      'parts',
    );
    const least = Math.min(...rows.map((r) => r.moles));
    const ratios = rows.map((r) => r.moles / least);
    let k = 0;
    for (let i = 1; i <= 12 && !k; i++)
      if (ratios.every((r) => Math.abs(r * i - Math.round(r * i)) <= tolerance)) k = i;
    check(
      k,
      'No simple whole-number ratio fits. Check the amounts or raise the tolerance.',
      'parts',
    );
    const raw = ratios.map((r) => Math.round(r * k));
    const d = raw.reduce(gcd);
    const atoms = new Map(rows.map((r, i) => [r.symbol, raw[i] / d]));
    const order = hill([...atoms.keys()]);
    const write = (n: number) => order.map((s) => s + subscript(atoms.get(s)! * n)).join('');
    const empiricalMass = sum(rows.map((r) => r.mass * atoms.get(r.symbol)!));
    let multiple: number | null = null;
    if (molarMass !== null) {
      const x = molarMass / empiricalMass;
      multiple = Math.round(x);
      check(
        multiple >= 1 && Math.abs(x - multiple) < 0.2,
        'That molar mass is not close to a whole multiple of the empirical mass.',
        'molarMass',
      );
    }
    return {
      empirical: write(1),
      empiricalMass,
      molecular: multiple === null ? null : write(multiple),
      multiple,
      ratios: rows.map((r, i) => ({
        element: r.symbol,
        moles: r.moles,
        ratio: ratios[i],
        atoms: atoms.get(r.symbol)!,
      })),
    };
  },
  examples: [
    {
      title: 'A simple sugar',
      inputs: {
        parts: [
          { element: 'C', amount: 40.0 },
          { element: 'H', amount: 6.71 },
          { element: 'O', amount: 53.29 },
        ],
        molarMass: 180.16,
      },
      outputs: { empirical: 'CH₂O', empiricalMass: 30.03, molecular: 'C₆H₁₂O₆', multiple: 6 },
      tolerance: 0.01,
    },
    {
      title: 'Water',
      inputs: {
        parts: [
          { element: 'H', amount: 11.19 },
          { element: 'O', amount: 88.81 },
        ],
        molarMass: null,
      },
      outputs: { empirical: 'H₂O', empiricalMass: 18.015 },
      tolerance: 0.01,
    },
    {
      title: 'Iron oxide by mass',
      inputs: {
        parts: [
          { element: 'Fe', amount: 5.59 },
          { element: 'O', amount: 2.4 },
        ],
        molarMass: null,
      },
      outputs: { empirical: 'Fe₂O₃', multiple: null },
    },
  ],
  refusals: [
    {
      inputs: {
        parts: [
          { element: 'C', amount: 40 },
          { element: 'H', amount: 6.71 },
          { element: 'O', amount: 53.29 },
        ],
        molarMass: 75,
      },
      message: 'whole multiple',
    },
  ],
});
