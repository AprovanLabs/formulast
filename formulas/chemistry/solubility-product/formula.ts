import { check, defineFormula, f } from 'formulast';
import { asked, logRoot, need, textbook } from '../_shared/reactions';

export default defineFormula({
  title: 'Solubility product',
  summary:
    'Converts between Ksp and molar solubility for a sparingly soluble salt, with or without a common ion.',
  about:
    'For a salt MₓAᵧ, the solubility product links the ion concentrations in a saturated solution. Enter how many cations and anions one formula unit releases. An ion already present in the water lowers the solubility, which is the common-ion effect. The result assumes ideal dilute behavior and ignores side reactions such as hydrolysis, complex formation, and ion pairing, which often make real salts more soluble than predicted.',
  tags: [
    'ksp',
    'solubility product',
    'molar solubility',
    'common ion effect',
    'precipitation',
    'solubility',
    'ion product',
  ],
  equation:
    'Ksp = [M]^x·[A]^y\nin pure water: Ksp = xˣ·yʸ·s^(x+y)\nwith a common ion: Ksp = (c_M + x·s)^x·(c_A + y·s)^y',
  sources: [textbook('15-1-precipitation-and-dissolution', 'Precipitation and Dissolution')],
  headline: { find: { ksp: 'product' } },
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'solubility',
      options: { solubility: 'Solubility from Ksp', ksp: 'Ksp from solubility' },
    }),
    cations: f.integer({
      label: 'Cations per formula unit',
      min: 1,
      max: 10,
      default: 1,
      help: 'For CaF₂ this is 1.',
    }),
    anions: f.integer({
      label: 'Anions per formula unit',
      min: 1,
      max: 10,
      default: 1,
      help: 'For CaF₂ this is 2.',
    }),
    ksp: asked('Ksp', undefined, 1e-150, 1e10, { find: 'solubility' }),
    solubility: asked('Molar solubility', 'mol/L', 1e-50, 100, { find: 'ksp' }),
    cation0: f.number({
      label: 'Cation already present',
      unit: 'mol/L',
      min: 0,
      max: 20,
      default: 0,
    }),
    anion0: f.number({
      label: 'Anion already present',
      unit: 'mol/L',
      min: 0,
      max: 20,
      default: 0,
    }),
    molarMass: f.optional(
      f.number({
        label: 'Molar mass of the salt',
        unit: 'g/mol',
        min: 1,
        max: 1e5,
        help: 'Optional, for solubility in g/L.',
      }),
    ),
  },
  outputs: {
    s: f.number({ label: 'Molar solubility', unit: 'mol/L' }),
    product: f.number({ label: 'Ksp' }),
    pksp: f.number({ label: 'pKsp', decimals: 2 }),
    grams: f.optional(f.number({ label: 'Solubility by mass', unit: 'g/L' })),
    cation: f.number({ label: 'Cation concentration', unit: 'mol/L' }),
    anion: f.number({ label: 'Anion concentration', unit: 'mol/L' }),
    pure: f.optional(f.number({ label: 'Solubility in pure water', unit: 'mol/L' })),
  },
  compute: (i) => {
    const x = i.cations,
      y = i.anions,
      m0 = i.cation0,
      a0 = i.anion0;
    const lnQ = (s: number) => x * Math.log(m0 + x * s) + y * Math.log(a0 + y * s);
    const pureOf = (lnK: number) => Math.exp((lnK - x * Math.log(x) - y * Math.log(y)) / (x + y));
    let s: number, lnK: number;
    if (i.find === 'solubility') {
      lnK = Math.log(need(i.ksp, 'ksp', 'Ksp'));
      const top = pureOf(lnK);
      check(
        m0 + a0 === 0 || x * Math.log(m0) + y * Math.log(a0) < lnK,
        'The ions already present exceed Ksp, so solid would precipitate.',
        'anion0',
      );
      s = m0 + a0 === 0 ? top : logRoot((v) => lnQ(v) - lnK, top * 1.0001);
    } else {
      s = need(i.solubility, 'solubility', 'the solubility');
      lnK = lnQ(s);
    }
    const K = i.find === 'solubility' ? i.ksp! : Math.exp(lnK);
    check(K > 0 && Number.isFinite(K), 'That Ksp is outside the range of numbers.');
    return {
      s,
      product: K,
      pksp: -lnK / Math.LN10,
      grams: i.molarMass === null ? null : s * i.molarMass,
      cation: m0 + x * s,
      anion: a0 + y * s,
      pure: m0 + a0 > 0 ? pureOf(lnK) : null,
    };
  },
  examples: [
    {
      title: 'Calcium fluoride',
      inputs: { anions: 2, ksp: 3.9e-11, molarMass: 78.07 },
      outputs: { s: 0.000213632934, grams: 0.0166783232 },
      tolerance: 1e-10,
    },
    {
      title: 'Silver chloride',
      inputs: { ksp: 1.77e-10 },
      outputs: { s: 1.33041347e-5 },
      tolerance: 1e-11,
    },
    {
      title: 'Calcium fluoride with added fluoride',
      inputs: { anions: 2, ksp: 3.9e-11, anion0: 0.01 },
      outputs: { s: 3.89939177e-7 },
      tolerance: 1e-13,
    },
    {
      title: 'Ksp of lead iodide',
      inputs: { find: 'ksp', anions: 2, solubility: 0.0013 },
      outputs: { product: 8.788e-9 },
      tolerance: 1e-15,
    },
    {
      title: 'Calcium phosphate',
      inputs: { cations: 3, anions: 2, ksp: 2.07e-33 },
      outputs: { s: 1.13896222e-7 },
      tolerance: 1e-13,
    },
  ],
  refusals: [{ inputs: { ksp: 1e-10, cation0: 0.1, anion0: 0.1 }, message: 'precipitate' }],
});
