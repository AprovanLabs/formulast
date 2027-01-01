import { check, defineFormula, f, gcd, sum } from 'formulast';
import { CIAAW, element, subscript } from '../_shared/chem';

/** Hill order: carbon, hydrogen, then alphabetical; all alphabetical without carbon. */
function hill(symbols: string[]) {
  const rank = (s: string) => (symbols.includes('C') ? (s === 'C' ? 0 : s === 'H' ? 1 : 2) : 2);
  return symbols.slice().sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
}

const reduce = (atoms: number[]) => {
  const d = atoms.reduce(gcd);
  return atoms.map((n) => n / d);
};

/** Whole empirical units in a molecule whose mass is within 5% of the given one, or 0. */
function units(molarMass: number, unitMass: number) {
  const x = molarMass / unitMass;
  const n = Math.round(x);
  return n >= 1 && Math.abs(x - n) / n <= 0.05 ? n : 0;
}

export default defineFormula({
  title: 'Empirical formula',
  summary: 'Turns the mass or percent of each element into the simplest whole-number formula.',
  about:
    'List each element with its mass in grams or its percent by mass. Each amount is converted to moles, divided by the smallest, and scaled up until every ratio is close to a whole number. Add the compound’s molar mass to get the molecular formula as well. The formula then has to come within 5% of that mass, and among the candidates the simplest one that fits the composition closely is chosen. The result is written in Hill order. Noisy measurements can lead to the wrong multiple. Without a molar mass, large molecules such as table sugar need a tighter tolerance.',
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
    const fits: number[][] = [];
    for (let i = 1; i <= 12; i++)
      if (ratios.every((r) => Math.abs(r * i - Math.round(r * i)) <= tolerance)) {
        fits.push(reduce(ratios.map((r) => Math.round(r * i))));
        if (molarMass === null) break;
      }
    const massOf = (c: number[]) => sum(c.map((n, i) => n * rows[i].mass));
    let best = fits[0];
    let multiple: number | null = null;
    if (molarMass !== null) {
      const total = sum(parts.map((p) => p.amount));
      const share = parts.map((p) => p.amount / total);
      // Also try the atom counts the molar mass itself implies.
      const guess = (molarMass * share[0]) / rows[0].mass / ratios[0];
      for (const k of [Math.floor(guess), Math.ceil(guess)])
        if (
          k >= 1 &&
          ratios.every((r) => Math.abs(r * k - Math.round(r * k)) <= Math.max(tolerance, 0.3))
        )
          fits.push(reduce(ratios.map((r) => Math.round(r * k))));
      const options = fits
        .map((c) => {
          const m = massOf(c);
          const n = units(molarMass, m);
          const off = Math.max(...c.map((v, i) => Math.abs((v * rows[i].mass) / m / share[i] - 1)));
          return { c, n, size: sum(c), score: off + 0.3 * Math.abs((n * m) / molarMass - 1) };
        })
        .filter((o) => o.n > 0)
        .sort((x, y) => x.size - y.size);
      check(
        options.length > 0,
        fits.length
          ? 'That molar mass is not close to a whole multiple of the empirical mass.'
          : 'No simple whole-number ratio fits. Check the amounts or raise the tolerance.',
        fits.length ? 'molarMass' : 'parts',
      );
      const top = Math.min(...options.map((o) => o.score));
      const pick = options.find((o) => o.score <= top + 0.003)!;
      best = pick.c;
      multiple = pick.n;
    }
    check(
      best,
      'No simple whole-number ratio fits. Check the amounts or raise the tolerance.',
      'parts',
    );
    const atoms = new Map(rows.map((r, i) => [r.symbol, best[i]]));
    const order = hill([...atoms.keys()]);
    const write = (n: number) => order.map((s) => s + subscript(atoms.get(s)! * n)).join('');
    const empiricalMass = massOf(best);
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
    {
      title: 'Table sugar, settled by its molar mass',
      inputs: {
        parts: [
          { element: 'C', amount: 42.11 },
          { element: 'H', amount: 6.48 },
          { element: 'O', amount: 51.41 },
        ],
        molarMass: 342.3,
      },
      outputs: {
        empirical: 'C₁₂H₂₂O₁₁',
        empiricalMass: 342.3,
        molecular: 'C₁₂H₂₂O₁₁',
        multiple: 1,
      },
      tolerance: 0.01,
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
    {
      inputs: {
        parts: [
          { element: 'H', amount: 11.19 },
          { element: 'O', amount: 88.81 },
        ],
        molarMass: 20.5,
      },
      message: 'whole multiple',
    },
  ],
});
