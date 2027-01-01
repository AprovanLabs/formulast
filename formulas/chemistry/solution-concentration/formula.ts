import { check, defineFormula, f } from 'formulast';
import { textbook } from '../_shared/reactions';

export default defineFormula({
  title: 'Solution concentration',
  summary:
    'Converts a solution’s strength among molarity, molality, mass percent, mole fraction, and ppm.',
  about:
    'Give the concentration in the unit you know and read it in the others. Converting between volume-based units such as molarity and mass-based units such as molality needs the density of the finished solution. Pure water’s density is close enough only for dilute solutions. The solution is treated as one solute in one solvent, and mole fraction counts each formula unit once even if it splits into ions.',
  tags: [
    'molality',
    'molarity to molality',
    'mass percent',
    'mole fraction',
    'ppm',
    'concentration conversion',
    'weight percent',
    'g/l to mol/l',
  ],
  equation:
    'w = mass fraction of solute\nmolarity = 1000·ρ·w ÷ M\nmolality = 1000·w ÷ (M·(1 − w))\nmole fraction = (w ÷ M) ÷ (w ÷ M + (1 − w) ÷ Mₛ)\nppm = w × 10⁶',
  sources: [
    textbook(
      '3-4-other-units-for-solution-concentrations',
      'Other Units for Solution Concentrations',
    ),
    textbook('11-4-colligative-properties', 'Colligative Properties'),
  ],
  headline: { known: { molarity: 'molalityOut' } },
  inputs: {
    known: f.choice({
      label: 'Known as',
      default: 'percent',
      options: {
        percent: 'Mass percent',
        molarity: 'Molarity',
        molality: 'Molality',
        fraction: 'Mole fraction',
        gl: 'Mass per volume',
        ppm: 'ppm by mass',
      },
    }),
    value: f.number({
      label: 'Concentration',
      unit: 'wt%',
      min: 0,
      max: 99.99,
      follows: {
        known: {
          molarity: { unit: 'mol/L', max: 100 },
          molality: { unit: 'mol/kg', max: 1000 },
          fraction: { unit: 'mol/mol', max: 0.9999 },
          gl: { unit: 'g/L', max: 20000 },
          ppm: { unit: 'ppm', max: 999900 },
        },
      },
    }),
    molarMass: f.number({ label: 'Molar mass of solute', unit: 'g/mol', min: 1, max: 1e7 }),
    density: f.number({
      label: 'Density of the solution',
      unit: 'g/mL',
      min: 0.1,
      max: 25,
      default: 1,
    }),
    solvent: f.number({
      label: 'Molar mass of solvent',
      unit: 'g/mol',
      min: 1,
      max: 1e5,
      default: 18.015,
      advanced: true,
      help: 'Water is 18.015.',
    }),
  },
  outputs: {
    molarityOut: f.number({ label: 'Molarity', unit: 'mol/L' }),
    molalityOut: f.number({ label: 'Molality', unit: 'mol/kg' }),
    percentOut: f.percent({ label: 'Mass percent' }),
    fractionOut: f.number({ label: 'Mole fraction of solute' }),
    glOut: f.number({ label: 'Mass per volume', unit: 'g/L' }),
    ppmOut: f.number({ label: 'Parts per million by mass', unit: 'ppm' }),
    solventOut: f.number({ label: 'Mole fraction of solvent' }),
  },
  compute: ({ known, value: v, molarMass: M, density, solvent: S }) => {
    const rho = density * 1000;
    let w: number;
    switch (known) {
      case 'percent':
        w = v / 100;
        break;
      case 'ppm':
        w = v / 1e6;
        break;
      case 'molarity':
        w = (v * M) / rho;
        break;
      case 'gl':
        w = v / rho;
        break;
      case 'molality':
        w = (v * M) / (1000 + v * M);
        break;
      default:
        w = (v * M) / (v * M + (1 - v) * S);
    }
    check(
      w < 1,
      'That much solute weighs more than the solution. Check the concentration and density.',
      'value',
    );
    const x = w / M / (w / M + (1 - w) / S);
    return {
      molarityOut: (rho * w) / M,
      molalityOut: (1000 * w) / (M * (1 - w)),
      percentOut: 100 * w,
      fractionOut: x,
      glOut: rho * w,
      ppmOut: w * 1e6,
      solventOut: 1 - x,
    };
  },
  examples: [
    {
      title: 'Concentrated hydrochloric acid',
      inputs: { value: 37, molarMass: 36.46, density: 1.19 },
      outputs: { molarityOut: 12.0762479, molalityOut: 16.1081072, fractionOut: 0.224918889 },
    },
    {
      title: '1 M salt water',
      inputs: { known: 'molarity', value: 1, molarMass: 58.44, density: 1.038 },
      outputs: { percentOut: 5.6300578, molalityOut: 1.02086651 },
    },
    {
      title: 'From molality',
      inputs: { known: 'molality', value: 2, molarMass: 60.06, density: 1.03 },
      outputs: { molarityOut: 1.83908867 },
    },
    {
      title: 'From mole fraction',
      inputs: { known: 'fraction', value: 0.1, molarMass: 46.07, density: 0.968 },
      outputs: { percentOut: 22.1272304 },
    },
    {
      title: 'From grams per liter',
      inputs: { known: 'gl', value: 9, molarMass: 58.44, density: 1.005 },
      outputs: { molarityOut: 0.154004107 },
    },
    {
      title: 'Trace amount in ppm',
      inputs: { known: 'ppm', value: 50, molarMass: 100 },
      outputs: { molarityOut: 0.0005 },
      tolerance: 1e-12,
    },
  ],
  refusals: [{ inputs: { known: 'molarity', value: 50, molarMass: 100 }, message: 'weighs more' }],
});
