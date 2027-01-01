import { check, defineFormula, f } from 'formulast';

const KEYS = ['c1', 'v1', 'c2', 'v2'] as const;

export default defineFormula({
  title: 'Dilution',
  summary: 'Solves C₁V₁ = C₂V₂ for whichever concentration or volume is missing.',
  about:
    'Diluting adds solvent and leaves the amount of dissolved substance unchanged. Fill in three of the four values and leave the one you want blank. Both concentrations must share a unit, such as mol/L or percent, and both volumes must share a unit. Volumes are assumed to add up exactly, which is close enough for dilute water solutions.',
  tags: [
    'dilution',
    'c1v1',
    'm1v1',
    'stock solution',
    'concentration',
    'solution',
    'dilute',
    'how to dilute a solution',
  ],
  equation: 'C₁·V₁ = C₂·V₂\nsolvent to add = V₂ − V₁',
  headline: 'solved',
  solve: {
    inputs: ['stockConcentration', 'stockVolume', 'finalConcentration', 'finalVolume'],
    count: 3,
  },
  inputs: {
    stockConcentration: f.optional(
      f.number({ label: 'Stock concentration (C₁)', min: 1e-12, max: 1e12 }),
    ),
    stockVolume: f.optional(f.number({ label: 'Stock volume (V₁)', min: 1e-12, max: 1e12 })),
    finalConcentration: f.optional(
      f.number({ label: 'Final concentration (C₂)', min: 1e-12, max: 1e12 }),
    ),
    finalVolume: f.optional(
      f.number({
        label: 'Final volume (V₂)',
        min: 1e-12,
        max: 1e12,
      }),
    ),
  },
  outputs: {
    v1: f.number({ label: 'Stock volume (V₁)' }),
    added: f.number({ label: 'Solvent to add' }),
    c1: f.number({ label: 'Stock concentration (C₁)' }),
    c2: f.number({ label: 'Final concentration (C₂)' }),
    v2: f.number({ label: 'Final volume (V₂)' }),
    factor: f.number({ label: 'Dilution factor', unit: '×' }),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: (i) => {
    const given = [i.stockConcentration, i.stockVolume, i.finalConcentration, i.finalVolume];
    check(
      given.filter((x) => x === null).length === 1,
      'Fill in three values and leave exactly one blank.',
    );
    const solved = KEYS[given.indexOf(null)];
    let [c1, v1, c2, v2] = given as number[];
    if (solved === 'c1') c1 = (c2 * v2) / v1;
    if (solved === 'v1') v1 = (c2 * v2) / c1;
    if (solved === 'c2') c2 = (c1 * v1) / v2;
    if (solved === 'v2') v2 = (c1 * v1) / c2;
    check(
      c2 <= c1 * (1 + 1e-12),
      'Diluting can’t make a solution stronger. The final concentration must not exceed the stock.',
    );
    return { v1, added: Math.max(0, v2 - v1), c1, c2, v2, factor: c1 / c2, solved };
  },
  examples: [
    {
      title: 'Salt solution from 2 M stock (mL)',
      inputs: { stockConcentration: 2, finalConcentration: 0.1, finalVolume: 250 },
      outputs: { v1: 12.5, added: 237.5, factor: 20 },
    },
    {
      title: 'Strength after topping up sugar syrup',
      inputs: {
        stockConcentration: 5,
        stockVolume: 20,
        finalVolume: 100,
      },
      outputs: { c2: 1, added: 80 },
    },
    {
      title: 'How much a stock will make',
      inputs: {
        stockConcentration: 2,
        stockVolume: 50,
        finalConcentration: 0.5,
      },
      outputs: { v2: 200, added: 150 },
    },
  ],
  refusals: [
    {
      inputs: { stockConcentration: 1, finalConcentration: 2, finalVolume: 10 },
      message: 'stronger',
    },
  ],
});
