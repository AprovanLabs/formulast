import { check, defineFormula, f } from 'formulast';
import { kelvin, logRoot, R_ATM, R_BAR, textbook } from '../_shared/reactions';

export default defineFormula({
  title: 'Equilibrium concentrations',
  summary:
    'Fills in an ICE table to find equilibrium amounts from starting amounts and K, and converts Kc to Kp.',
  about:
    'List each species in the balanced equation with its coefficient and starting amount. The reaction then runs forward or backward until the reaction quotient equals K. The equation is solved exactly, without the small-x shortcut. Leave out pure solids and liquids, and the solvent. Use one kind of amount throughout: mol/L with Kc, or partial pressures with Kp. The Kc–Kp conversion assumes every listed species is an ideal gas and that Kp uses the chosen pressure unit.',
  tags: [
    'ice table',
    'equilibrium constant',
    'kc',
    'kp',
    'kc to kp',
    'reaction quotient',
    'chemical equilibrium',
    'rice table',
    'equilibrium concentration',
  ],
  equation: 'K = Π [products]^ν ÷ Π [reactants]^ν\n[i] = [i]₀ ± νᵢ·x\nKp = Kc·(R·T)^Δn',
  sources: [
    textbook('13-4-equilibrium-calculations', 'Equilibrium Calculations'),
    textbook('13-2-equilibrium-constants', 'Equilibrium Constants'),
  ],
  inputs: {
    k: f.number({ label: 'Equilibrium constant K', min: 1e-100, max: 1e100 }),
    species: f.table({
      label: 'Species',
      min: 2,
      max: 10,
      columns: {
        name: f.text({ label: 'Species', maxLength: 30, default: '' }),
        side: f.choice({
          label: 'Side',
          options: { reactant: 'Reactant', product: 'Product' },
          default: 'reactant',
        }),
        coefficient: f.number({ label: 'Coefficient', min: 0.1, max: 20, default: 1 }),
        initial: f.number({ label: 'Initial amount', min: 0, max: 1e6, default: 0 }),
      },
    }),
    basis: f.choice({
      label: 'K is',
      default: 'kc',
      options: { kc: 'Kc (mol/L)', kp: 'Kp (partial pressures)' },
    }),
    gases: f.boolean({
      label: 'All species are gases',
      default: true,
      help: 'Adds the conversion between Kc and Kp.',
    }),
    temperature: f.number({
      label: 'Temperature',
      unit: '°C',
      min: -250,
      max: 5000,
      default: 25,
      when: { gases: true },
    }),
    pressureUnit: f.choice({
      label: 'Pressure unit of Kp',
      default: 'atm',
      options: { atm: 'atm', bar: 'bar' },
      when: { gases: true },
    }),
  },
  outputs: {
    extent: f.number({
      label: 'Extent of reaction x',
      help: 'Change in a species with coefficient 1. Negative means the reaction ran backward.',
    }),
    direction: f.text({ label: 'Direction' }),
    q: f.optional(f.number({ label: 'Initial reaction quotient Q' })),
    conversion: f.optional(f.percent({ label: 'Share of limiting species consumed' })),
    converted: f.optional(f.number({ label: 'Kp', follows: { basis: { kp: { label: 'Kc' } } } })),
    deltaN: f.optional(f.number({ label: 'Change in moles of gas Δn' })),
    ice: f.table({
      label: 'ICE table',
      columns: {
        name: f.text({ label: 'Species' }),
        initial: f.number({ label: 'Initial' }),
        change: f.number({ label: 'Change' }),
        final: f.number({ label: 'Equilibrium' }),
      },
    }),
  },
  compute: ({ k, species, basis, gases, temperature: tc, pressureUnit }) => {
    const nu = species.map((s) => (s.side === 'product' ? s.coefficient : -s.coefficient));
    check(
      nu.some((v) => v < 0) && nu.some((v) => v > 0),
      'List at least one reactant and one product.',
      'species',
    );
    const c0 = species.map((s) => s.initial);
    // Limits of x in each direction and the species that sets them.
    let fwd = Infinity,
      back = Infinity,
      limF = 0,
      limB = 0;
    nu.forEach((v, i) => {
      if (v < 0 && c0[i] / -v < fwd) {
        fwd = c0[i] / -v;
        limF = i;
      }
      if (v > 0 && c0[i] / v < back) {
        back = c0[i] / v;
        limB = i;
      }
    });
    check(
      fwd > 0 || back > 0,
      'Give starting amounts for every reactant or for every product.',
      'species',
    );
    const lnK = Math.log(k);
    const excess = (c: number[]) => {
      let s = -lnK;
      for (let i = 0; i < c.length; i++) s += nu[i] * Math.log(c[i]);
      return s;
    };
    const start = excess(c0);
    // Amounts when the limiting reactant has `r` left, or the limiting product has `r` left.
    const fromF = (r: number) =>
      c0.map((c, i) => (i === limF ? r : Math.max(0, c + nu[i] * fwd + (nu[i] / nu[limF]) * r)));
    const fromB = (r: number) =>
      c0.map((c, i) => (i === limB ? r : Math.max(0, c - nu[i] * back + (nu[i] / nu[limB]) * r)));
    const total = fwd + back;
    const mid = fromF((total / 2) * -nu[limF]);
    const still = Math.abs(start) <= 1e-12;
    const dir = start < 0 ? 1 : -1;
    const reach = (dir > 0 ? fwd : back) / 2;
    const moved = (d: number) => c0.map((c, i) => Math.max(0, c + dir * nu[i] * d));
    let c = c0;
    let x = 0;
    if (!still && dir * excess(moved(reach)) > 0) {
      // A short move keeps its precision when measured from the start.
      const d = logRoot((d) => dir * excess(moved(d)), reach);
      c = moved(d);
      x = dir * d;
    } else if (!still && excess(mid) < 0) {
      const r = logRoot((r) => -excess(fromF(r)), (total / 2) * -nu[limF]);
      c = fromF(r);
      x = (c0[limF] - r) / -nu[limF];
    } else if (!still) {
      const r = logRoot((r) => excess(fromB(r)), (total / 2) * nu[limB]);
      c = fromB(r);
      x = (r - c0[limB]) / nu[limB];
    }
    const dn = Math.round(nu.reduce((s, v) => s + v, 0) * 1e9) / 1e9;
    const rt = (pressureUnit === 'atm' ? R_ATM : R_BAR) * kelvin(tc);
    const other = basis === 'kc' ? k * rt ** dn : k / rt ** dn;
    const q = Math.exp(start + lnK);
    return {
      extent: x,
      direction: still
        ? 'Already at equilibrium'
        : x > 0
          ? 'Forward, toward products'
          : 'Reverse, toward reactants',
      q: Number.isFinite(q) ? q : null,
      conversion: still ? null : 100 * (x > 0 ? x / fwd : -x / back),
      converted: gases && Number.isFinite(other) && other > 0 ? other : null,
      deltaN: gases ? dn : null,
      ice: species.map((s, i) => ({
        name: s.name.trim() || `Species ${i + 1}`,
        initial: c0[i],
        change: nu[i] * x + 0,
        final: c[i],
      })),
    };
  },
  examples: [
    {
      title: 'Hydrogen iodide formation',
      inputs: {
        k: 50.5,
        species: [
          { name: 'H2', side: 'reactant', coefficient: 1, initial: 0.5 },
          { name: 'I2', side: 'reactant', coefficient: 1, initial: 0.5 },
          { name: 'HI', side: 'product', coefficient: 2, initial: 0 },
        ],
        temperature: 448,
      },
      outputs: {
        extent: 0.39018634,
        ice: [{ final: 0.10981366 }, { final: 0.10981366 }, { final: 0.78037268 }],
        converted: 50.5,
      },
    },
    {
      title: 'N₂O₄ splitting into NO₂',
      inputs: {
        k: 0.36,
        basis: 'kp',
        species: [
          { name: 'N2O4', side: 'reactant', coefficient: 1, initial: 0.1 },
          { name: 'NO2', side: 'product', coefficient: 2, initial: 0 },
        ],
        temperature: 100,
      },
      outputs: { ice: [{ final: 0.04 }, { final: 0.12 }], converted: 0.0117571344 },
    },
    {
      title: 'Ammonia decomposing backward',
      inputs: {
        k: 0.5,
        species: [
          { name: 'N2', side: 'reactant', coefficient: 1, initial: 0 },
          { name: 'H2', side: 'reactant', coefficient: 3, initial: 0 },
          { name: 'NH3', side: 'product', coefficient: 2, initial: 1 },
        ],
        temperature: 400,
        pressureUnit: 'bar',
      },
      outputs: {
        direction: 'Reverse, toward reactants',
        ice: [{ final: 0.31625575 }, { final: 0.94876725 }, { final: 0.3674885 }],
        converted: 0.000159616555,
        deltaN: -2,
      },
    },
    {
      title: 'All species present at the start',
      inputs: {
        k: 1.8,
        species: [
          { name: 'PCl5', side: 'reactant', coefficient: 1, initial: 2 },
          { name: 'PCl3', side: 'product', coefficient: 1, initial: 0.5 },
          { name: 'Cl2', side: 'product', coefficient: 1, initial: 0.2 },
        ],
        temperature: 250,
      },
      outputs: { q: 0.05, ice: [{ final: 1 }, { final: 1.5 }, { final: 1.2 }] },
    },
    {
      title: 'Weak acid in water',
      inputs: {
        k: 1.8e-5,
        gases: false,
        species: [
          { name: 'CH3COOH', side: 'reactant', coefficient: 1, initial: 0.1 },
          { name: 'H+', side: 'product', coefficient: 1, initial: 0 },
          { name: 'CH3COO-', side: 'product', coefficient: 1, initial: 0 },
        ],
      },
      outputs: { extent: 0.00133267097, converted: null },
      tolerance: 1e-10,
    },
    {
      title: 'Trace of free copper from a complex',
      inputs: {
        k: 1.7e13,
        gases: false,
        species: [
          { name: 'Cu2+', side: 'reactant', coefficient: 1, initial: 0 },
          { name: 'NH3', side: 'reactant', coefficient: 4, initial: 0.5 },
          { name: 'Cu(NH3)4 2+', side: 'product', coefficient: 1, initial: 0.1 },
        ],
      },
      outputs: { extent: -9.41176471e-14, direction: 'Reverse, toward reactants' },
      tolerance: 1e-20,
    },
    {
      title: 'Already at equilibrium',
      inputs: {
        k: 4,
        species: [
          { name: 'A', side: 'reactant', initial: 0.5 },
          { name: 'B', side: 'product', initial: 2 },
        ],
      },
      outputs: { extent: 0, direction: 'Already at equilibrium' },
    },
  ],
  refusals: [
    {
      inputs: {
        k: 1,
        species: [
          { side: 'reactant', initial: 1 },
          { side: 'reactant', initial: 1 },
        ],
      },
      message: 'one product',
    },
  ],
});
