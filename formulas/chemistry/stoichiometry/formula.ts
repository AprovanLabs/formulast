import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Stoichiometry and yield',
  summary:
    'Finds the limiting reagent, the theoretical yield, and the percent yield of a reaction.',
  about:
    'Enter each reactant with its coefficient from the balanced equation, the mass available, and its molar mass. The reactant that supports the fewest rounds of reaction runs out first and caps how much product can form. Add the mass you actually collected to get the percent yield. The reaction is assumed to go to completion with no side reactions.',
  tags: [
    'stoichiometry',
    'limiting reagent',
    'limiting reactant',
    'theoretical yield',
    'percent yield',
    'excess reagent',
    'moles',
    'which reactant runs out',
  ],
  equation:
    'n = m ÷ M\nextent ξ = min(nᵢ ÷ coefficientᵢ)\ntheoretical yield = ξ × coefficient × M product\n% yield = actual ÷ theoretical × 100',
  inputs: {
    reactants: f.table({
      label: 'Reactants',
      min: 1,
      max: 8,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40, default: '' }),
        coefficient: f.number({ label: 'Coefficient', min: 0.01, max: 1000, default: 1 }),
        mass: f.number({ label: 'Mass', unit: 'g', min: 1e-9, max: 1e12 }),
        molarMass: f.number({ label: 'Molar mass', unit: 'g/mol', min: 1, max: 1e7 }),
      },
    }),
    productCoefficient: f.number({
      label: 'Product coefficient',
      min: 0.01,
      max: 1000,
      default: 1,
    }),
    productMolarMass: f.number({ label: 'Product molar mass', unit: 'g/mol', min: 1, max: 1e7 }),
    actual: f.optional(f.number({ label: 'Actual yield', unit: 'g', min: 0, max: 1e12 })),
  },
  outputs: {
    theoretical: f.number({ label: 'Theoretical yield', unit: 'g' }),
    limiting: f.text({ label: 'Limiting reagent' }),
    productMoles: f.number({ label: 'Product formed', unit: 'mol' }),
    percentYield: f.optional(f.percent({ label: 'Percent yield', decimals: 1 })),
    usage: f.table({
      label: 'Reactant use',
      columns: {
        name: f.text({ label: 'Reactant' }),
        moles: f.number({ label: 'Available', unit: 'mol' }),
        used: f.number({ label: 'Used', unit: 'g' }),
        left: f.number({ label: 'Left over', unit: 'g' }),
      },
    }),
  },
  compute: ({ reactants, productCoefficient, productMolarMass, actual }) => {
    const rows = reactants.map((r, i) => {
      const moles = r.mass / r.molarMass;
      return {
        ...r,
        name: r.name.trim() || `Reactant ${i + 1}`,
        moles,
        extent: moles / r.coefficient,
      };
    });
    const extent = Math.min(...rows.map((r) => r.extent));
    const out = (r: { extent: number }) => r.extent <= extent * (1 + 1e-9);
    const productMoles = extent * productCoefficient;
    const theoretical = productMoles * productMolarMass;
    check(
      actual === null || actual <= theoretical * 10,
      'The actual yield is far above the theoretical yield. Check the inputs.',
      'actual',
    );
    return {
      theoretical,
      limiting: rows
        .filter(out)
        .map((r) => r.name)
        .join(' and '),
      productMoles,
      percentYield: actual === null ? null : (100 * actual) / theoretical,
      usage: rows.map((r) => {
        const used = out(r) ? r.mass : extent * r.coefficient * r.molarMass;
        return { name: r.name, moles: r.moles, used, left: Math.max(0, r.mass - used) };
      }),
    };
  },
  examples: [
    {
      title: 'Generic reaction 2 A + B → 2 C',
      inputs: {
        reactants: [
          { name: 'A', coefficient: 2, mass: 10, molarMass: 20 },
          { name: 'B', coefficient: 1, mass: 12, molarMass: 40 },
        ],
        productCoefficient: 2,
        productMolarMass: 40,
        actual: 16,
      },
      outputs: {
        theoretical: 20,
        limiting: 'A',
        productMoles: 0.5,
        percentYield: 80,
        usage: [{ left: 0 }, { left: 2 }],
      },
    },
    {
      title: 'Exactly balanced amounts',
      inputs: {
        reactants: [
          { name: 'A', coefficient: 1, mass: 30, molarMass: 60 },
          { name: 'B', coefficient: 1, mass: 20, molarMass: 40 },
        ],
        productMolarMass: 100,
      },
      outputs: { theoretical: 50, limiting: 'A and B', percentYield: null },
    },
    {
      title: 'Unnamed reactants, one to one',
      inputs: {
        reactants: [
          { mass: 10, molarMass: 20 },
          { mass: 10, molarMass: 40 },
        ],
        productMolarMass: 60,
      },
      outputs: { theoretical: 15, limiting: 'Reactant 2' },
    },
  ],
});
