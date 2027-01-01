import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { readings } from './parse';

const go = (equation: string) => run(formula, { equation });
const one = (term: string) => readings(`${term} -> H2`)[0].left[0];

// Solved independently with exact fractions in Python.
// biome-ignore format: compact data
const solved: [string, number[]][] = [
  ["Al + HCl -> AlCl3 + H2", [2, 6, 2, 3]],
  ["Al2(SO4)3 + Ca(OH)2 -> Al(OH)3 + CaSO4", [1, 3, 2, 3]],
  ["C8H18 + O2 -> CO2 + H2O", [2, 25, 16, 18]],
  ["NaHCO3 + H2SO4 -> Na2SO4 + CO2 + H2O", [2, 1, 1, 2, 2]],
  ["KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2", [2, 16, 2, 2, 8, 5]],
  ["Cu + HNO3 -> Cu(NO3)2 + NO + H2O", [3, 8, 3, 2, 4]],
  ["K4Fe(CN)6 + KMnO4 + H2SO4 -> KHSO4 + Fe2(SO4)3 + MnSO4 + HNO3 + CO2 + H2O", [10, 122, 299, 162, 5, 122, 60, 60, 188]],
  ["Na2CO3.10H2O + HCl -> NaCl + H2O + CO2", [1, 2, 2, 11, 1]],
  ["FeS2 + O2 -> Fe2O3 + SO2", [4, 11, 2, 8]],
  ["MnO4^- + C2O4^2- + H+ -> Mn^2+ + CO2 + H2O", [2, 5, 16, 2, 10, 8]],
  ["Zn + NO3- + OH- + H2O -> Zn(OH)4^2- + NH3", [4, 1, 7, 6, 4, 1]],
  ["I- + IO3- + H+ -> I2 + H2O", [5, 1, 6, 3, 3]],
];
// Random systems classified with scipy.optimize.linprog.
// biome-ignore format: compact data
const classified: [string, string][] = [
  ["H3C3 + H2C -> H + C", "ambiguous"],
  ["HC2O2 + HO + CO2 -> C3O2 + HC2O3 + C2", "ambiguous"],
  ["HC2 + H -> C3 + H3C2 + C + H3C", "ambiguous"],
  ["CO3 + H3CO3 -> HCO + H2C2O3 + H3CO2 + HCO3", "impossible"],
  ["H2CO3 + H3CO + H2CO2 -> CO + H2CO + H2 + H3C2O", "impossible"],
  ["H2 + H2C3 + H3C -> HC2 + C", "impossible"],
  ["H3CO3 + C2O + HC3O + O -> H3C2 + H3C + H2C2O3 + H3C2O2", "ambiguous"],
  ["HC2 + C + C2 -> H3C + H2C + HC", "impossible"],
  ["HC + H2C -> HC3 + HC2 + H + H3C", "ambiguous"],
  ["CO2 + H -> H2CO + H3C2O + HCO + H3CO2", "impossible"],
  ["H2 + HC2O2 + H + HCO3 -> H2CO3 + HO", "impossible"],
  ["H3 + HC3 -> C2 + H3C", "ambiguous"],
  ["C2 + H3C -> H + H2C + C", "ambiguous"],
  ["HCO + HC -> HC3O3 + HO", "impossible"],
  ["H3 + HC2 + H + H3CO2 -> HC2O2 + HCO + HCO3", "impossible"],
  ["HO + H + CO + H3C3O3 -> HC2O3 + O + HC3O2 + H2O2", "ambiguous"],
  ["H3C + H2C + C3 -> HC + C", "ambiguous"],
  ["H3O + C2O + HO3 -> H3C3O2 + H2CO2 + H2C3O3", "ambiguous"],
  ["HO3 + HCO2 -> C + HC3O3 + H3C3O", "impossible"],
  ["H3O + O2 + HC3 -> HCO2 + H2CO3", "ambiguous"],
  ["HC3O3 + C + CO -> HCO + H2O + H2C3O2 + H2", "impossible"],
  ["C3 + HC2O -> C3O2 + CO2 + HC", "ambiguous"],
  ["HC + H2 + H2C3 + C -> H3C2 + H3", "ambiguous"],
  ["H3C2O3 + H3C3 -> HO2 + H2C2O2", "impossible"],
  ["H + C2 + HC -> HC2 + H3C3 + H2C + H3C", "ambiguous"],
  ["H2CO + H3O2 + CO3 + H3C2 -> H3CO3 + HC2O + H2C", "ambiguous"],
  ["H2CO + CO3 + H2C2O2 -> HCO + HC3O + H2O", "ambiguous"],
  ["H2C3O3 + H2CO + HC2O -> H3C2O3 + HO", "impossible"],
  ["H3C3O + H3CO + H2C3O -> HCO3 + CO + H2CO3", "impossible"],
  ["H2O + H3CO2 + HCO -> H3O + HO2 + HC2O3 + H3C3O", "ambiguous"],
  ["H2C2O2 + H3O + H3CO2 -> C2O + HCO", "impossible"],
  ["HC3O2 + HC2 + HC3O + HO3 -> H3O + CO3", "ambiguous"],
  ["H3C3O + H3C + HCO3 + H2CO2 -> HCO + H + H2CO", "ambiguous"],
  ["H3 + H3C -> H2C3 + HC", "impossible"],
  ["HC3 + C3O3 + H2C3O3 -> H3C3O + C2O3 + HO", "ambiguous"],
  ["CO + H2 -> H2O + HC2O2", "impossible"],
  ["HCO + H2C2O -> H2O + H2C3O", "impossible"],
  ["CO2 + H2C3O2 + HCO + H3C -> HC3O + HO3 + H2CO + HC", "ambiguous"],
  ["HC2O2 + H3C2 + HC2O + C3 -> H3C2O + C3O + O + H2CO", "ambiguous"],
  ["C3 + O2 + H3C2O -> H2CO + H2CO3", "impossible"],
  ["HCO2 + H3C3O + H3C3 + H3C3O2 -> H2CO3 + H2C2", "impossible"],
  ["HO + HC2O3 -> H3O + C2O", "impossible"],
  ["H3C3O3 + H2C2O3 + H2O -> HC2O + H3", "impossible"],
  ["CO2 + H3C -> HCO + HCO2", "balanced"],
  ["H2CO + HO2 + HCO2 -> CO2 + HO3 + HC2O3", "impossible"],
  ["H3C3O2 + C2O -> HCO2 + C3", "balanced"],
  ["HC + CO3 -> HC2O + H", "balanced"],
  ["HC2O3 + H3C3O3 -> HCO3 + HC2O", "balanced"],
  ["H3O3 + HC3 -> H3CO + CO", "balanced"],
  ["CO + H2CO -> H3O2 + HC3O2", "balanced"],
  ["H2C2O3 + HO -> HCO2 + H2O", "balanced"],
  ["H2C2O + HO2 -> H3C2 + H2C2O2", "balanced"],
  ["CO + HC -> C3O + H3CO3", "balanced"],
  ["C2O2 + H3O -> HC2 + O", "balanced"],
  ["C2O3 + H3CO -> H2CO2 + H3C", "balanced"],
  ["HC + HCO2 -> H3 + HC2O2", "balanced"],
  ["H3 + HC2O2 -> HO + HC", "balanced"],
  ["HO + HC3O2 -> HC + O3", "balanced"],
  ["H2CO3 + HC3O -> H2CO + CO3", "balanced"],
  ["HCO3 + H3C -> H2O + H2C3O2", "balanced"],
];

describe('balancing', () => {
  it.each(solved)('%s', (eq, want) => expect(go(eq).coefficients).toEqual(want));
  it.each(classified)('%s is %s', (eq, want) => expect(go(eq).status).toBe(want));

  it('offers valid alternatives when ambiguous', () => {
    const o = go('C + O2 -> CO + CO2');
    expect(o.possibilities.length).toBe(3);
    for (const { balance: p } of o.possibilities) {
      const [c, o2, co, co2] = p
        .split(/ \+ | → /)
        .map((t: string) => Number(/^\d*/.exec(t)![0] || 1));
      expect(c).toBe(co + co2);
      expect(2 * o2).toBe(co + 2 * co2);
    }
  });

  it('explains impossible equations', () => {
    expect(go('H2O -> H2 + O2 + N2').explanation).toContain('N is among the products');
    expect(go('H2O -> H2O2').explanation).toContain('No set of coefficients');
    expect(go('Fe^2+ -> Fe^3+').explanation).toContain('charge');
    expect(go('CO2 + O2 -> CO').explanation).toContain('O2 moves to the other side');
    expect(go('NaHCO3 -> Na2CO3 + CO2 + H2O + Na').explanation).toContain('Na can’t take part');
    // Two independent balances exist, but none uses every substance as written.
    expect(go('H2 + H2O -> O2 + H2O2').explanation).toContain('at least one substance');
  });

  it('flags repeated substances', () => {
    expect(go('H2 + H2 + O2 -> H2O').explanation).toContain('twice');
    expect(go('Na+ + H2O + H+ -> Na+ + H3O+').explanation).toContain('both sides');
  });
});

describe('parsing', () => {
  it.each([
    ['Fe3+', 3, 1],
    ['Fe^3+', 3, 1],
    ['Fe^{3+}', 3, 1],
    ['Fe^+3', 3, 1],
    ['Fe(3+)', 3, 1],
    ['Fe+3', 3, 1],
    ['Fe+++', 3, 1],
    ['Fe³⁺', 3, 1],
    ['Fe 3+', 3, 1],
    ['SO4^2-', -2, 4],
    ['SO₄²⁻', -2, 4],
    ['SO42-', -2, 4],
    ['SO4 2-', -2, 4],
    ['NH4+', 1, 4],
    ['OH−', -1, 1],
    ['[Fe(CN)6]4-', -4, 6],
    ['I3-', -1, 3],
    ['Na+(aq)', 1, 1],
  ])('reads %s', (term, charge, count) => {
    const s = one(term);
    expect(s.charge).toBe(charge);
    expect(Math.max(...s.atoms.values())).toBe(count);
  });

  it('reads electrons, hydrates, and nested groups', () => {
    expect(one('e-').charge).toBe(-1);
    expect(one('MgSO4*7H2O').atoms.get('O')).toBe(11);
    expect(one('((CH3)3C)2O').atoms.get('C')).toBe(8);
  });

  it('accepts other arrows and missing spaces', () => {
    for (const eq of [
      'H2+O2=H2O',
      'H2 + O2 → H2O',
      'H2 + O2 => H2O',
      'H₂ + O₂ ⟶ H₂O',
      'H2 + O2 <=> H2O',
    ])
      expect(go(eq).coefficients).toEqual([2, 1, 2]);
    expect(go('Zn+Cu2+->Zn2++Cu').coefficients).toEqual([1, 1, 1, 1]);
    expect(go('Fe^3++e-->Fe^2+').coefficients).toEqual([1, 1, 1]);
  });

  it('ignores typed coefficients', () => {
    const o = go('3H2 + O2 -> H2O');
    expect(o.coefficients).toEqual([2, 1, 2]);
    expect(o.note).toContain('ignored');
  });

  it.each([
    ['H2 + O2', 'Separate'],
    ['H2 -> H -> H', 'single arrow'],
    ['-> H2', 'both sides'],
    ['h2 -> H2', 'capital'],
    ['Xx2 -> H2', 'element symbol'],
    ['Ca(OH2 -> Ca', 'never closed'],
    ['CaOH)2 -> Ca', 'match'],
    ['H0 -> H', 'Counts'],
    ['constructor -> H2', 'capital'],
    ['H2 + -> H2', 'nothing after'],
  ])('refuses %s', (equation, msg) => expect(refusal(formula, { equation })).toContain(msg));
});

describe('charges that could be atom counts', () => {
  it.each([
    ['Mg2+ + N3- -> Mg3N2', '3Mg²⁺ + 2N³⁻ → Mg3N2', 'N3^-'],
    ['N3- + Li+ = Li3N', 'N³⁻ + 3Li⁺ → Li3N', 'N3^-'],
    ['AlN -> Al3+ + N3-', 'AlN → Al³⁺ + N³⁻', 'N3^-'],
    ['Na+ + N3- -> NaN3', 'Na⁺ + N3⁻ → NaN3', 'N^3-'],
    ['Pb2+(aq) + N3-(aq) -> Pb(N3)2(s)', 'Pb²⁺(aq) + 2N3⁻(aq) → Pb(N3)2(s)', 'N^3-'],
    ['Mg2+ + O2- -> MgO', 'Mg²⁺ + O²⁻ → MgO', 'O2^-'],
    ['K+ + O2- -> KO2', 'K⁺ + O2⁻ → KO2', 'O^2-'],
    ['O2- + H+ -> O2 + H2O2', '2O2⁻ + 2H⁺ → O2 + H2O2', 'O^2-'],
    ['Si4+ + N3- + O2- -> Si2N2O', '2Si⁴⁺ + 2N³⁻ + O²⁻ → Si2N2O', 'N3^-'],
    ['C12H23+ + e- -> C12H23', 'C12H23⁺ + e⁻ → C12H23', 'C12H2^3+'],
    ['Ba2+ + (SO4)2- -> BaSO4', 'Ba²⁺ + (SO4)²⁻ → BaSO4', '(SO4)2^-'],
  ])('%s', (eq, want, other) => {
    const o = go(eq);
    expect(o.balanced).toBe(want);
    expect(o.note).toContain(`Write ${other} for`);
  });

  it('explains the reading when nothing balances', () => {
    const o = go('N3- + K+ -> NaCl');
    expect(o.status).toBe('impossible');
    expect(o.note).toContain('Read N3- as N3⁻. Write N^3- for N³⁻.');
  });

  it.each([
    ['N^3-', -3, 1],
    ['N3^-', -1, 3],
    ['O₂-', -1, 2],
    ['O₂⁻', -1, 2],
    ['O²⁻', -2, 1],
    ['O3-', -1, 3],
    ['C6H12+', 1, 12],
    ['Zn(OH)42-', -2, 4],
    ['SO₄2-', -2, 4],
    ['SO4^(2-)', -2, 4],
    ['SO4[2-]', -2, 4],
    ['SO4{2-}', -2, 4],
    ['SO4^--', -2, 4],
    ['[SO4^2-]', -2, 4],
    ['Fe^+++', 3, 1],
    ['Fe +3', 3, 1],
    ['Na+ (aq)', 1, 1],
  ])('reads %s', (term, charge, count) => {
    const s = one(term);
    expect(s.charge).toBe(charge);
    expect(Math.max(...s.atoms.values())).toBe(count);
  });

  it('reads bracketed electrons and spaced hydrates', () => {
    expect(one('(e-)').charge).toBe(-1);
    expect(one('CuSO4 · 5H2O').atoms.get('O')).toBe(9);
  });
});

describe('charges next to an arrow', () => {
  it('keeps the charge of an anion before an unspaced arrow', () => {
    expect(go('H++OH-->H2O').balanced).toBe('H⁺ + OH⁻ → H2O');
  });

  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const sup = (q: number) => `${Math.abs(q) > 1 ? SUP[Math.abs(q)] : ''}${q > 0 ? '⁺' : '⁻'}`;
  const forms = (body: string, q: number) => {
    if (!q) return [body];
    const n = Math.abs(q);
    const d = n > 1 ? String(n) : '';
    const c = q > 0 ? '+' : '-';
    return [
      `${body}^${d}${c}`,
      `${body}^{${d}${c}}`,
      `${body}^${c}${n}`,
      `${body}(${d}${c})`,
      `${body} ${n}${c}`,
      `${body}${c}${n}`,
      `${body}${sup(q)}`,
      `${body}${c.repeat(n)}`,
    ];
  };
  type T = [string, number];
  const cases: [T[], T[], number[]][] = [
    [
      [
        ['H', 1],
        ['OH', -1],
      ],
      [['H2O', 0]],
      [1, 1, 1],
    ],
    [
      [
        ['Ba', 2],
        ['SO4', -2],
      ],
      [['BaSO4', 0]],
      [1, 1, 1],
    ],
    [
      [
        ['Fe', 3],
        ['OH', -1],
      ],
      [['Fe(OH)3', 0]],
      [1, 3, 1],
    ],
    [
      [
        ['MnO4', -1],
        ['H', 1],
        ['e', -1],
      ],
      [
        ['Mn', 2],
        ['H2O', 0],
      ],
      [1, 8, 5, 1, 4],
    ],
    [
      [
        ['Zn', 0],
        ['Cu', 2],
      ],
      [
        ['Zn', 2],
        ['Cu', 0],
      ],
      [1, 1, 1, 1],
    ],
    [
      [
        ['H2', 0],
        ['O2', 0],
      ],
      [['H2O', 0]],
      [2, 1, 2],
    ],
    [
      [['NaOH', 0]],
      [
        ['Na', 1],
        ['OH', -1],
      ],
      [1, 1, 1],
    ],
  ];
  const arrows = ['->', '-->', '--->', '=', '=>', '==>', '<=>', '<->', '→', '⟶', '⇌', '➔', '=='];
  it.each(cases)('reads every spelling of %j', (left, right, want) => {
    for (let f = 0; f < 8; f++) {
      const w = ([b, q]: T) => forms(b, q)[q ? f : 0];
      for (const arrow of arrows)
        for (const [plus, gap] of [
          ['+', ''],
          [' + ', ''],
          [' + ', ' '],
          ['+ ', ' '],
        ]) {
          const eq = `${left.map(w).join(plus)}${gap}${arrow}${gap}${right.map(w).join(plus)}`;
          expect(go(eq).coefficients, eq).toEqual(want);
        }
    }
  });

  it.each([
    ['H+ + OH−->H2O', [1, 1, 1]],
    ['Ba2+ + SO4^2−->BaSO4', [1, 1, 1]],
    ['Ba2+ + SO4^--->BaSO4', [1, 1, 1]],
    ['Mg2++N3--->Mg3N2', [3, 2, 1]],
    ['K++O2--->KO2', [1, 1, 1]],
    ['H2 + O2 - > H2O', [2, 1, 2]],
    ['H2＋O2＝H2O', [2, 1, 2]],
  ])('%s', (eq, want) => expect(go(eq).coefficients).toEqual(want));

  it.each([
    '-->',
    '--->',
    '^-->H',
    '-=>H',
    'H---->',
    'H+--->+',
    '()+-->H',
    'H^--->H^',
    '−−->H',
    'H 2->',
    ')->( ',
  ])('refuses or explains %s', (eq) => {
    let status = 'refused';
    try {
      status = go(eq).status;
    } catch {
      expect(refusal(formula, { equation: eq })).toBeTruthy();
    }
    expect(status).not.toBe('balanced');
  });
});
