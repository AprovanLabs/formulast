import { defineFormula, f } from 'formulast';
import { molarMassInput } from '../_shared/chem';

export default defineFormula({
  title: 'Molarity',
  summary:
    'Finds the concentration in moles per liter from the mass dissolved and the final volume.',
  about:
    'Molarity counts moles of dissolved substance in each liter of finished solution. Use the total volume after dissolving, which is a little more than the water you started with. The result assumes everything dissolved. Because liquids expand when warmed, molarity shifts slightly with temperature.',
  tags: [
    'molarity',
    'molar concentration',
    'concentration',
    'mol/l',
    'solution',
    'moles',
    'solute',
    'what is the concentration',
  ],
  equation: 'n = m ÷ M\nc = n ÷ V',
  inputs: {
    mass: f.number({ label: 'Mass dissolved', unit: 'g', min: 0, max: 1e9 }),
    molarMass: molarMassInput(),
    volume: f.number({ label: 'Final solution volume', unit: 'mL', min: 0.001, max: 1e10 }),
  },
  outputs: {
    molarity: f.number({ label: 'Molarity', unit: 'mol/L' }),
    millimolar: f.number({ label: 'In millimolar', unit: 'mmol/L' }),
    moles: f.number({ label: 'Amount dissolved', unit: 'mol' }),
    massConcentration: f.number({ label: 'Mass concentration', unit: 'g/L' }),
    weightVolume: f.percent({ label: 'Weight per volume (g/100 mL)', decimals: 3 }),
  },
  compute: ({ mass, molarMass, volume }) => {
    const L = volume / 1000;
    const moles = mass / molarMass;
    return {
      molarity: moles / L,
      millimolar: (moles / L) * 1000,
      moles,
      massConcentration: mass / L,
      weightVolume: mass / L / 10,
    };
  },
  examples: [
    {
      title: 'Salt in half a liter',
      inputs: { mass: 5.844, molarMass: 58.44, volume: 500 },
      outputs: { molarity: 0.2, millimolar: 200, moles: 0.1, massConcentration: 11.688 },
    },
    {
      title: 'Sugar solution',
      inputs: { mass: 34.23, molarMass: 342.3, volume: 250 },
      outputs: { molarity: 0.4, weightVolume: 13.692 },
    },
  ],
});
