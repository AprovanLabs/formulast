import { defineFormula, f } from 'formulast';
import { type Parsed, readings, type Species, show } from './parse';
import { alternatives, nullSpace, positive, type Vec } from './solve';

const STATUS = { balanced: 'Balanced', impossible: 'Impossible', ambiguous: 'Ambiguous' };

const list = (xs: string[]) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

const clip = (s: string, max = 1500) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Balances one reading. Without `full`, only whether it balances matters. */
function balance(parsed: Parsed, full: boolean) {
  const { left, right, notes } = parsed;
  const all: Species[] = [...left, ...right];
  const n = all.length;
  const L = left.length;
  const names = all.map(show);
  const note = notes.length ? clip(notes.join(' '), 600) : null;

  const write = (v: Vec) => {
    const side = (from: number, to: number) =>
      names
        .slice(from, to)
        .map((s, i) => `${v[from + i] === 1n ? '' : v[from + i]}${s}`)
        .join(' + ');
    return `${side(0, L)} → ${side(L, n)}`;
  };
  const none = (status: 'impossible' | 'ambiguous', why: string, possibilities: string[] = []) => ({
    balanced: status === 'impossible' ? 'Can’t be balanced' : 'More than one way to balance',
    status,
    explanation: clip(why),
    coefficients: [],
    substances: [],
    totals: [],
    possibilities: possibilities.map((balance) => ({ balance })),
    note,
  });

  // The same substance twice on one side, or on both.
  const key = (s: Species) =>
    `${[...s.atoms].sort((p, q) => (p[0] < q[0] ? -1 : 1)).join(';')}|${s.charge}`;
  const keys = all.map(key);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (keys[i] !== keys[j]) continue;
      const same = j < L || i >= L;
      const label = names[i] === names[j] ? names[i] : `${names[i]} and ${names[j]}`;
      if (same)
        return none(
          'ambiguous',
          names[i] === names[j]
            ? `${label} appears twice on the same side. Write it once.`
            : `${label} have the same composition and sit on the same side, so they can stand in for each other.`,
        );
    }

  const elements: string[] = [];
  for (const s of all) for (const e of s.atoms.keys()) if (!elements.includes(e)) elements.push(e);
  const A: Vec[] = elements.map((e) =>
    all.map((s, i) => BigInt((s.atoms.get(e) ?? 0) * (i < L ? 1 : -1))),
  );
  const charged = all.some((s) => s.charge !== 0);
  if (charged) A.push(all.map((s, i) => BigInt(s.charge * (i < L ? 1 : -1))));

  for (let r = 0; r < elements.length; r++) {
    const inL = A[r].some((a) => a > 0n);
    const inR = A[r].some((a) => a < 0n);
    if (!inR)
      return none('impossible', `${elements[r]} is among the reactants but not the products.`);
    if (!inL)
      return none('impossible', `${elements[r]} is among the products but not the reactants.`);
  }

  const basis = nullSpace(A, n);
  if (!basis.length)
    return none(
      'impossible',
      `No set of coefficients conserves every element${charged ? ' and the charge' : ''}. Check the formulas${charged ? ' and charges' : ''}.`,
    );

  if (basis.length > 1) {
    const stuck = names.filter((_, j) => basis.every((b) => b[j] === 0n));
    if (stuck.length)
      return none('impossible', `${list(stuck)} can’t take part in any balance of this equation.`);
    const found = positive(A, n);
    if (!found)
      return none(
        'impossible',
        'Every balance would need at least one substance on the other side of the arrow.',
      );
    const both = names.filter((_, i) => i < L && keys.indexOf(keys[i], L) >= 0);
    return none(
      'ambiguous',
      both.length
        ? `${list(both)} ${both.length > 1 ? 'appear' : 'appears'} on both sides, so any amount can be added to each. Remove the extra.`
        : `This equation mixes ${basis.length} independent reactions, so the ratio between them is free. Balance each reaction separately.`,
      (full ? alternatives(basis, found, 3) : [found]).map((v) => clip(write(v), 600)),
    );
  }

  let v = basis[0];
  const plus = v.filter((a) => a > 0n).length;
  const minus = v.filter((a) => a < 0n).length;
  if (minus > plus) v = v.map((a) => -a);
  const unused = names.filter((_, j) => v[j] === 0n);
  if (unused.length)
    return none(
      'impossible',
      `${list(unused)} can’t take part: the rest balances only without ${unused.length > 1 ? 'them' : 'it'}.`,
    );
  if (plus && minus) {
    const wrong = names.filter((_, j) => v[j] < 0n);
    return none(
      'impossible',
      `It balances only if ${list(wrong)} ${wrong.length > 1 ? 'move' : 'moves'} to the other side of the arrow.`,
    );
  }

  const coefficients = v.map(Number);
  const sum = (r: number, from: number, to: number) => {
    let t = 0;
    for (let j = from; j < to; j++) t += coefficients[j] * Number(A[r][j]);
    return t;
  };
  const totals = elements.map((element, r) => ({
    element,
    reactants: sum(r, 0, L),
    products: 0 - sum(r, L, n),
  }));
  if (charged)
    totals.push({
      element: 'Charge',
      reactants: sum(elements.length, 0, L),
      products: -sum(elements.length, L, n) + 0,
    });

  return {
    balanced: write(v),
    status: 'balanced' as const,
    explanation: null,
    coefficients,
    substances: names.map((substance, j) => ({
      substance,
      side: j < L ? 'Reactant' : 'Product',
      coefficient: coefficients[j],
    })),
    totals,
    possibilities: [],
    note,
  };
}

/** The likeliest reading that balances, or the likeliest reading when none does. */
function choose(all: Parsed[]) {
  const first = balance(all[0], true);
  if (first.status === 'balanced') return first;
  let fallback = -1;
  for (let i = 1; i < all.length; i++) {
    const r = balance(all[i], false);
    if (r.status === 'balanced') return balance(all[i], true);
    if (fallback < 0 && first.status === 'impossible' && r.possibilities.length) fallback = i;
  }
  return fallback < 0 ? first : balance(all[fallback], true);
}

export default defineFormula({
  title: 'Chemical equation balancer',
  summary:
    'Balances a chemical equation with the smallest whole-number coefficients, including ions and hydrates.',
  about:
    'Finds the smallest whole numbers that give every element, and the total charge, the same count on both sides. The arithmetic is exact. Write groups in brackets as in Ca3(PO4)2, hydrates as CuSO4·5H2O or CuSO4.5H2O, and charges as Na+, Fe3+, SO4^2-, or SO₄²⁻. Use e- for electrons. Mark a charge with ^ when it could be mistaken for an atom count, as in Hg2^2+. When a bare digit could be either, as in N3- (nitride or azide) and O2- (oxide or superoxide), the reading that balances the equation is used and a note says which. An equation is impossible when no positive coefficients balance it, and ambiguous when several independent balances exist, as with two competing reactions written as one. Balancing only conserves atoms and charge; it doesn’t check that a reaction happens.',
  tags: [
    'balance chemical equation',
    'stoichiometry',
    'chemical reaction',
    'redox',
    'half reaction',
    'ionic equation',
    'coefficients',
    'conservation of mass',
    'how to balance an equation',
  ],
  equation:
    'For each element and for charge: Σ aᵢ·nᵢ (reactants) = Σ bⱼ·nⱼ (products)\nThe coefficients are the smallest positive whole numbers in the null space of that system.',
  sources: [
    {
      title:
        'Blakley (1982), Chemical equation balancing: A general method which is quick, simple, and by hand, J. Chem. Educ. 59, 728',
      url: 'https://doi.org/10.1021/ed059p728',
    },
  ],
  inputs: {
    equation: f.text({
      label: 'Equation',
      maxLength: 300,
      help: 'For example Fe + O2 -> Fe2O3, Ca(OH)2 + H3PO4 = Ca3(PO4)2 + H2O, or Cu + Ag+ -> Cu^2+ + Ag.',
    }),
  },
  outputs: {
    balanced: f.text({ label: 'Result' }),
    status: f.choice({ label: 'Status', options: STATUS }),
    explanation: f.optional(f.text({ label: 'Why' })),
    coefficients: f.hidden(
      f.list({ label: 'Coefficients', of: f.number({ label: 'Coefficient' }) }),
    ),
    substances: f.table({
      label: 'Coefficients',
      columns: {
        substance: f.text({ label: 'Substance' }),
        side: f.text({ label: 'Side' }),
        coefficient: f.number({ label: 'Coefficient' }),
      },
    }),
    totals: f.table({
      label: 'Atoms on each side',
      columns: {
        element: f.text({ label: 'Element' }),
        reactants: f.number({ label: 'Reactants' }),
        products: f.number({ label: 'Products' }),
      },
    }),
    possibilities: f.table({
      label: 'Some possible balances',
      columns: { balance: f.text({ label: 'Balanced equation' }) },
    }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ equation }) => choose(readings(equation)),
  checks: {
    'Both sides match': (o) => o.totals.every((t) => t.reactants === t.products),
    'Coefficients are positive whole numbers': (o) =>
      o.coefficients.every((c) => c >= 1 && Number.isInteger(c)),
    'Only balanced results have coefficients': (o) =>
      (o.status === 'balanced') === o.coefficients.length > 0,
  },
  probes: [
    { equation: 'C100H202 + O2 -> CO2 + H2O' },
    { equation: 'K4[Fe(CN)6] + KMnO4 + H2SO4 -> KHSO4 + Fe2(SO4)3 + MnSO4 + HNO3 + CO2 + H2O' },
    { equation: 'CH4 + C2H6 + C3H8 + C4H10 + O2 + H2 -> CO2 + CO + H2O + CH3OH + C2H5OH + C' },
    {
      equation:
        'Fe + FeO + Fe2O3 + Fe3O4 + O2 + O3 -> FeO2 + Fe4O5 + Fe5O7 + Fe7O9 + Fe8O11 + Fe9O13',
    },
    {
      equation:
        'H999C998O997N996 + S995P994 -> H993C992 + O991N990S989P988 + H2O + CO2 + NH3 + SO2 + P4O10 + C + N2 + H2',
    },
    { equation: 'Na + K + Li + Cl2 + Br2 + I2 -> NaCl + KBr + LiI + NaBr + KCl + LiCl' },
    { equation: '(((((((CH3)9)9)9)9)9)9) + O2 -> CO2 + H2O' },
    { equation: 'Mg2+ + N3- + O2- -> Mg3N2 + MgO' },
    {
      equation:
        'C999H998O997N996 + Fe22- + Co23- + Ni24- + Cu25- + Zn26----> C997H996 + O995N994 + Fe + Co + Ni + Cu',
    },
    {
      equation:
        'C2H22+ + C3H23+ + C4H24+ + C5H25+ + O2 + H2----> CO2 + CO + H2O + CH3OH + C2H5OH + C',
    },
  ],
  examples: [
    {
      title: 'Burning propane',
      inputs: { equation: 'C3H8 + O2 -> CO2 + H2O' },
      outputs: { balanced: 'C3H8 + 5O2 → 3CO2 + 4H2O', coefficients: [1, 5, 3, 4] },
    },
    {
      title: 'Neutralizing phosphoric acid',
      inputs: { equation: 'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O' },
      outputs: { coefficients: [3, 2, 1, 6] },
    },
    {
      title: 'Rusting iron',
      inputs: { equation: 'Fe + O2 = Fe2O3' },
      outputs: { balanced: '4Fe + 3O2 → 2Fe2O3' },
    },
    {
      title: 'Heating a hydrate',
      inputs: { equation: 'CuSO4·5H2O -> CuSO4 + H2O' },
      outputs: { coefficients: [1, 1, 5] },
    },
    {
      title: 'Copper in silver nitrate solution',
      inputs: { equation: 'Cu(s) + Ag+(aq) -> Cu2+(aq) + Ag(s)' },
      outputs: { balanced: 'Cu(s) + 2Ag⁺(aq) → Cu²⁺(aq) + 2Ag(s)' },
    },
    {
      title: 'Permanganate and iron(II)',
      inputs: { equation: 'MnO4- + Fe^2+ + H+ -> Mn^2+ + Fe^3+ + H2O' },
      outputs: { coefficients: [1, 5, 8, 1, 5, 4] },
    },
    {
      title: 'Dichromate half-reaction',
      inputs: { equation: 'Cr2O7^2- + H+ + e- -> Cr^3+ + H2O' },
      outputs: { coefficients: [1, 14, 6, 2, 7] },
    },
    {
      title: 'Photosynthesis',
      inputs: { equation: 'CO2 + H2O -> C6H12O6 + O2' },
      outputs: { coefficients: [6, 6, 1, 6] },
    },
    {
      title: 'Ambiguous: two oxides of carbon',
      inputs: { equation: 'C + O2 -> CO + CO2' },
      outputs: { status: 'ambiguous' },
    },
    {
      title: 'Impossible: missing element',
      inputs: { equation: 'Na + Cl2 -> NaCl + KCl' },
      outputs: { status: 'impossible' },
    },
  ],
  refusals: [{ inputs: { equation: 'H2 + O2' }, message: '->' }],
});
