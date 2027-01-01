import { check, defineFormula, f, steps, sum } from 'formulast';
import { pressureUnit } from '../_shared/chem';
import { byPressureUnit, textbook } from '../_shared/reactions';

export default defineFormula({
  title: 'Raoult’s law',
  summary: 'Finds the vapor pressure and vapor composition above an ideal mixture of liquids.',
  about:
    'Each component of an ideal liquid mixture adds vapor pressure in proportion to its mole fraction and its own vapor pressure when pure. Give every component’s amount and pure vapor pressure at the same temperature. Use zero for a solute that does not evaporate, and count dissolved ions as separate particles. Similar liquids such as benzene and toluene follow the law closely. Dissimilar ones such as ethanol and water can deviate a lot and may form azeotropes.',
  tags: [
    'raoults law',
    'raoult',
    'vapor pressure lowering',
    'vapor composition',
    'ideal solution',
    'mole fraction',
    'vapor liquid equilibrium',
    'distillation',
  ],
  equation: 'xᵢ = nᵢ ÷ n total\npᵢ = xᵢ·Pᵢ°\nP total = Σ pᵢ\nyᵢ = pᵢ ÷ P total\nα = P₁° ÷ P₂°',
  sources: [textbook('11-4-colligative-properties', 'Colligative Properties')],
  inputs: {
    components: f.table({
      label: 'Components',
      min: 2,
      max: 12,
      columns: {
        name: f.text({ label: 'Component', maxLength: 30, default: '' }),
        amount: f.number({
          label: 'Amount (mol)',
          min: 0,
          max: 1e12,
          help: 'Moles or mole fractions.',
        }),
        pure: f.number({
          label: 'Pure vapor pressure',
          unit: 'atm',
          follows: byPressureUnit,
          min: 0,
          max: 1e9,
        }),
      },
    }),
    unit: pressureUnit(),
  },
  outputs: {
    total: f.number({ label: 'Total vapor pressure', unit: 'atm', follows: byPressureUnit }),
    lowering: f.optional(
      f.number({
        label: 'Vapor pressure lowering',
        unit: 'atm',
        follows: byPressureUnit,
        help: 'Drop below the pure solvent.',
      }),
    ),
    volatility: f.optional(
      f.number({
        label: 'Relative volatility',
        help: 'Ratio of the two pure vapor pressures, larger over smaller.',
      }),
    ),
    parts: f.table({
      label: 'Liquid and vapor',
      columns: {
        name: f.text({ label: 'Component' }),
        x: f.number({ label: 'Liquid fraction', decimals: 4 }),
        partial: f.number({ label: 'Partial pressure', unit: 'atm', follows: byPressureUnit }),
        y: f.number({ label: 'Vapor fraction', decimals: 4 }),
      },
    }),
    curve: f.table({
      label: 'Across all compositions',
      columns: {
        x: f.number({ label: 'Fraction of first component', decimals: 2 }),
        total: f.number({ label: 'Total pressure', unit: 'atm', follows: byPressureUnit }),
        first: f.number({ label: 'First component', unit: 'atm', follows: byPressureUnit }),
        second: f.number({ label: 'Second component', unit: 'atm', follows: byPressureUnit }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'x',
    y: ['total', 'first', 'second'],
    title: 'Vapor pressure by composition',
  },
  compute: ({ components }) => {
    const n = sum(components.map((c) => c.amount));
    check(n > 0, 'Enter an amount above zero for at least one component.', 'components');
    const p = components.map((c) => (c.amount / n) * c.pure);
    const total = sum(p);
    check(
      total > 0,
      'At least one component present needs a vapor pressure above zero.',
      'components',
    );
    const volatile = components.filter((c) => c.pure > 0);
    const two = components.length === 2;
    const [a, b] = [components[0].pure, components[1].pure];
    return {
      total,
      lowering: volatile.length === 1 ? volatile[0].pure - total : null,
      volatility: two && a > 0 && b > 0 ? Math.max(a, b) / Math.min(a, b) : null,
      parts: components.map((c, k) => ({
        name: c.name.trim() || `Component ${k + 1}`,
        x: c.amount / n,
        partial: p[k],
        y: p[k] / total,
      })),
      curve: two
        ? steps(0, 1, 21).map((x) => ({
            x,
            total: x * a + (1 - x) * b,
            first: x * a,
            second: (1 - x) * b,
          }))
        : [],
    };
  },
  examples: [
    {
      title: 'Benzene and toluene at 20 °C',
      inputs: {
        unit: 'mmhg',
        components: [
          { name: 'Benzene', amount: 1, pure: 75 },
          { name: 'Toluene', amount: 1, pure: 22 },
        ],
      },
      outputs: {
        total: 48.5,
        volatility: 3.40909091,
        parts: [{ y: 0.773195876 }, { y: 0.226804124 }],
      },
    },
    {
      title: 'Sugar in water at 25 °C',
      inputs: {
        unit: 'kpa',
        components: [
          { name: 'Water', amount: 55.5, pure: 3.17 },
          { name: 'Sucrose', amount: 1, pure: 0 },
        ],
      },
      outputs: { total: 3.11389381, lowering: 0.0561061947 },
    },
    {
      title: 'Three components',
      inputs: {
        components: [
          { amount: 2, pure: 0.8 },
          { amount: 3, pure: 0.4 },
          { amount: 5, pure: 0.1 },
        ],
      },
      outputs: { total: 0.33, parts: [{ y: 0.484848485 }, { y: 0.363636364 }, { y: 0.151515152 }] },
    },
    {
      title: 'Hexane and heptane in bar',
      inputs: {
        unit: 'bar',
        components: [
          { name: 'Hexane', amount: 0.3, pure: 0.2 },
          { name: 'Heptane', amount: 0.7, pure: 0.06 },
        ],
      },
      outputs: { total: 0.102 },
    },
    {
      title: 'In psi',
      inputs: {
        unit: 'psi',
        components: [
          { amount: 1, pure: 20 },
          { amount: 3, pure: 8 },
        ],
      },
      outputs: { total: 11 },
    },
  ],
  refusals: [
    {
      inputs: {
        components: [
          { amount: 1, pure: 0 },
          { amount: 0, pure: 1 },
        ],
      },
      message: 'vapor pressure',
    },
  ],
});
