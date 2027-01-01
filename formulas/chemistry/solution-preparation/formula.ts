import { defineFormula, f } from 'formulast';
import { molarMassInput } from '../_shared/chem';

const SCALE = { m: 1, mm: 1e-3, um: 1e-6 };

export default defineFormula({
  title: 'Solution preparation',
  summary: 'Works out the mass to dissolve for a target molarity and volume.',
  about:
    'Weigh out the mass shown, dissolve it in part of the solvent, then top up to the final volume. For a hydrate, enter the molar mass including its water. If the solid is less than pure, the mass is increased to make up for it. Check separately that this much will actually dissolve.',
  tags: [
    'solution preparation',
    'make a solution',
    'molarity',
    'mass needed',
    'grams needed',
    'solution',
    'concentration',
    'how much solid to weigh',
  ],
  equation: 'n = c·V\nm = n·M ÷ purity',
  inputs: {
    concentration: f.number({
      label: 'Target concentration',
      unit: 'mol/L',
      follows: { unit: { mm: { unit: 'mmol/L' }, um: { unit: 'µmol/L' } } },
      min: 1e-9,
      max: 1e9,
    }),
    unit: f.choice({
      label: 'Unit',
      default: 'm',
      options: { m: 'mol/L (M)', mm: 'mmol/L (mM)', um: 'µmol/L (µM)' },
    }),
    volume: f.number({ label: 'Final volume', unit: 'mL', min: 0.001, max: 1e10 }),
    molarMass: molarMassInput(),
    purity: f.percent({
      label: 'Purity of the solid',
      min: 1,
      max: 100,
      default: 100,
      advanced: true,
    }),
  },
  outputs: {
    grams: f.number({ label: 'Mass to weigh out', unit: 'g' }),
    milligrams: f.number({ label: 'In milligrams', unit: 'mg' }),
    moles: f.number({ label: 'Amount of solute', unit: 'mol' }),
    perLiter: f.number({ label: 'Mass per liter', unit: 'g/L' }),
    method: f.text({ label: 'Method' }),
  },
  compute: ({ concentration, unit, volume, molarMass, purity }) => {
    const c = concentration * SCALE[unit];
    const moles = (c * volume) / 1000;
    const grams = (moles * molarMass * 100) / purity;
    return {
      grams,
      milligrams: grams * 1000,
      moles,
      perLiter: (c * molarMass * 100) / purity,
      method: `Dissolve ${Number(grams.toPrecision(4))} g, then add solvent up to ${volume} mL.`,
    };
  },
  examples: [
    {
      title: '250 mL of 0.5 M salt water',
      inputs: { concentration: 0.5, volume: 250, molarMass: 58.44 },
      outputs: { grams: 7.305, moles: 0.125, perLiter: 29.22 },
    },
    {
      title: 'Sugar solution from 98% pure sugar',
      inputs: { concentration: 100, unit: 'mm', volume: 1000, molarMass: 342.3, purity: 98 },
      outputs: { grams: 34.92857 },
      tolerance: 0.00001,
    },
    {
      title: 'Very dilute sugar solution',
      inputs: { concentration: 500, unit: 'um', volume: 200, molarMass: 342.3 },
      outputs: { milligrams: 34.23, moles: 0.0001 },
      tolerance: 1e-9,
    },
  ],
});
