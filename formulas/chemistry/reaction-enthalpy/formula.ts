import { check, defineFormula, f } from 'formulast';
import { textbook } from '../_shared/reactions';

export default defineFormula({
  title: 'Reaction enthalpy',
  summary:
    'Finds the heat of a reaction from enthalpies of formation or from the energies of bonds broken and formed.',
  about:
    'With enthalpies of formation, subtract the reactants’ total from the products’ total. Elements in their standard state count as zero. With bond energies the subtraction runs the other way: breaking bonds costs energy and forming them releases it. Bond energies are averages, so that route gives a rough estimate for gas-phase reactions. The result is per mole of reaction as written. A negative value means heat is released.',
  tags: [
    'enthalpy of reaction',
    'heat of reaction',
    'hess law',
    'enthalpy of formation',
    'bond energy',
    'delta h',
    'exothermic',
    'endothermic',
    'thermochemistry',
  ],
  equation: 'ΔH = Σ n·ΔH°f (products) − Σ n·ΔH°f (reactants)\nΔH ≈ Σ bonds broken − Σ bonds formed',
  sources: [
    textbook('5-3-enthalpy', 'Enthalpy'),
    textbook('7-5-strengths-of-ionic-and-covalent-bonds', 'Strengths of Ionic and Covalent Bonds'),
    { title: 'NIST Chemistry WebBook', url: 'https://webbook.nist.gov/chemistry/' },
  ],
  inputs: {
    method: f.choice({
      label: 'Method',
      default: 'formation',
      options: { formation: 'Enthalpies of formation', bonds: 'Bond energies' },
    }),
    species: f.table({
      label: 'Species',
      min: 0,
      max: 20,
      default: [],
      when: { method: 'formation' },
      columns: {
        name: f.text({ label: 'Species', maxLength: 30, default: '' }),
        side: f.choice({
          label: 'Side',
          options: { reactant: 'Reactant', product: 'Product' },
          default: 'reactant',
        }),
        count: f.number({ label: 'Coefficient', min: 0.01, max: 1000, default: 1 }),
        energy: f.number({ label: 'ΔH°f', unit: 'kJ/mol', min: -1e5, max: 1e5, default: 0 }),
      },
    }),
    bonds: f.table({
      label: 'Bonds',
      min: 0,
      max: 30,
      default: [],
      when: { method: 'bonds' },
      columns: {
        name: f.text({ label: 'Bond', maxLength: 30, default: '' }),
        side: f.choice({
          label: 'Change',
          options: { broken: 'Broken', formed: 'Formed' },
          default: 'broken',
        }),
        count: f.number({ label: 'Number', min: 0.01, max: 1000, default: 1 }),
        energy: f.number({ label: 'Bond energy', unit: 'kJ/mol', min: 0, max: 5000 }),
      },
    }),
    moles: f.optional(
      f.number({
        label: 'Moles of reaction',
        unit: 'mol',
        min: 0,
        max: 1e12,
        help: 'Optional. How many moles of the reaction as written take place.',
      }),
    ),
  },
  outputs: {
    enthalpy: f.number({ label: 'Enthalpy of reaction ΔH', unit: 'kJ/mol', decimals: 1 }),
    kind: f.text({ label: 'Type' }),
    kcal: f.number({ label: 'In kilocalories', unit: 'kcal/mol', decimals: 1 }),
    first: f.number({
      label: 'Sum for reactants',
      unit: 'kJ',
      decimals: 1,
      follows: { method: { bonds: { label: 'Energy to break bonds' } } },
    }),
    second: f.number({
      label: 'Sum for products',
      unit: 'kJ',
      decimals: 1,
      follows: { method: { bonds: { label: 'Energy released forming bonds' } } },
    }),
    heat: f.optional(f.number({ label: 'Heat for this amount', unit: 'kJ' })),
  },
  compute: ({ method, species, bonds, moles }) => {
    let first = 0;
    let second = 0;
    let seen1 = false;
    let seen2 = false;
    const rows = method === 'formation' ? species : bonds;
    for (const r of rows) {
      if (r.side === 'reactant' || r.side === 'broken') {
        first += r.count * r.energy;
        seen1 = true;
      } else {
        second += r.count * r.energy;
        seen2 = true;
      }
    }
    if (method === 'formation')
      check(seen1 && seen2, 'List at least one reactant and one product.', 'species');
    else check(rows.length > 0, 'List the bonds broken and formed.', 'bonds');
    const h = method === 'formation' ? second - first : first - second;
    return {
      enthalpy: h,
      kind:
        Math.abs(h) < 1e-9
          ? 'Thermoneutral'
          : h < 0
            ? 'Exothermic (releases heat)'
            : 'Endothermic (absorbs heat)',
      kcal: h / 4.184,
      first,
      second,
      heat: moles === null ? null : h * moles,
    };
  },
  examples: [
    {
      title: 'Burning methane',
      inputs: {
        species: [
          { name: 'CH4(g)', energy: -74.6 },
          { name: 'O2(g)', count: 2, energy: 0 },
          { name: 'CO2(g)', side: 'product', energy: -393.5 },
          { name: 'H2O(l)', side: 'product', count: 2, energy: -285.8 },
        ],
        moles: 2,
      },
      outputs: { enthalpy: -890.5, heat: -1781, kcal: -212.834608 },
    },
    {
      title: 'Decomposing limestone',
      inputs: {
        species: [
          { name: 'CaCO3(s)', energy: -1207.6 },
          { name: 'CaO(s)', side: 'product', energy: -634.9 },
          { name: 'CO2(g)', side: 'product', energy: -393.5 },
        ],
      },
      outputs: { enthalpy: 179.2, kind: 'Endothermic (absorbs heat)' },
    },
    {
      title: 'HCl from bond energies',
      inputs: {
        method: 'bonds',
        bonds: [
          { name: 'H–H', energy: 436 },
          { name: 'Cl–Cl', energy: 243 },
          { name: 'H–Cl', side: 'formed', count: 2, energy: 432 },
        ],
      },
      outputs: { enthalpy: -185, first: 679, second: 864 },
    },
  ],
  refusals: [{ inputs: { species: [{ name: 'A', energy: 10 }] }, message: 'one product' }],
});
