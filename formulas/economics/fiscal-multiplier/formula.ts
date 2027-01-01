import { check, defineFormula, f } from 'formulast';
import { num, OPENSTAX } from '../_shared/fields';

export default defineFormula({
  title: 'Fiscal multiplier',
  summary:
    'Works out spending and tax multipliers from the propensity to consume and the resulting change in GDP.',
  about:
    'In the simple Keynesian model, each round of spending becomes income that is partly spent again. Income taxes and imports leak out of every round and shrink the multiplier. Enter a tax cut as a negative tax change. The tax multiplier applies to lump-sum taxes and, with the sign flipped, to transfers. Raising spending and taxes by the same amount gives the balanced budget multiplier. These are textbook upper bounds: they assume idle capacity and fixed prices and interest rates, and measured multipliers are usually smaller.',
  tags: [
    'spending multiplier',
    'tax multiplier',
    'keynesian multiplier',
    'mpc',
    'marginal propensity to consume',
    'balanced budget multiplier',
    'fiscal policy',
    'how much will gdp rise',
  ],
  equation:
    'spending multiplier = 1 ÷ (1 − MPC(1 − t) + MPM)\ntax multiplier = −MPC × spending multiplier\nbalanced budget multiplier = (1 − MPC) × spending multiplier\nΔGDP = spending multiplier × ΔG + tax multiplier × ΔT',
  sources: [OPENSTAX],
  inputs: {
    mpc: f.number({
      label: 'Marginal propensity to consume',
      help: 'Share of each extra unit of disposable income that is spent, from 0 to 1.',
      min: 0,
      max: 0.99,
      step: 0.05,
    }),
    spending: f.number({
      label: 'Change in government spending',
      min: -1e15,
      max: 1e15,
      default: 0,
    }),
    taxes: f.number({
      label: 'Change in lump-sum taxes',
      help: 'Negative for a tax cut or a rise in transfers.',
      min: -1e15,
      max: 1e15,
      default: 0,
    }),
    taxRate: f.percent({
      label: 'Income tax rate',
      help: 'Share of extra income taken in tax.',
      min: 0,
      max: 90,
      default: 0,
    }),
    imports: f.number({
      label: 'Marginal propensity to import',
      help: 'Share of each extra unit of income spent on imports.',
      min: 0,
      max: 1,
      step: 0.05,
      default: 0,
    }),
    gap: f.optional(
      f.number({
        label: 'GDP gap to close',
        help: 'Optional. Positive for a shortfall, negative for excess output.',
        min: -1e15,
        max: 1e15,
      }),
    ),
  },
  outputs: {
    multiplier: num('Spending multiplier'),
    taxMultiplier: num('Tax multiplier'),
    balanced: num('Balanced budget multiplier'),
    change: num('Change in GDP'),
    fromSpending: num('From spending'),
    fromTaxes: num('From taxes'),
    mps: num('Marginal propensity to save'),
    spendingNeeded: f.optional(num('Spending change to close the gap')),
    taxNeeded: f.optional(num('Or tax change to close the gap')),
    rounds: f.table({
      label: 'Rounds of spending',
      columns: {
        round: f.integer({ label: 'Round' }),
        added: num('Added this round'),
        total: num('Cumulative change'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'rounds',
    x: 'round',
    y: ['added'],
    title: 'GDP added in each round',
  },
  compute: ({ mpc, spending, taxes, taxRate, imports, gap }) => {
    const keep = mpc * (1 - taxRate / 100) - imports;
    check(
      keep >= 0,
      'The propensity to import cannot exceed the share of extra income spent after tax.',
      'imports',
    );
    const k = 1 / (1 - keep);
    const kt = -mpc * k;
    const rounds = [];
    let added = spending - mpc * taxes;
    let total = 0;
    if (added !== 0)
      for (let round = 1; round <= 12; round++) {
        total += added;
        rounds.push({ round, added, total });
        added *= keep;
      }
    return {
      multiplier: k,
      taxMultiplier: kt || 0,
      balanced: (1 - mpc) * k,
      change: k * spending + kt * taxes,
      fromSpending: k * spending,
      fromTaxes: kt * taxes || 0,
      mps: 1 - mpc,
      spendingNeeded: gap === null ? null : gap / k,
      taxNeeded: gap === null || mpc === 0 ? null : gap / kt,
      rounds,
    };
  },
  examples: [
    {
      title: 'Stimulus of 100 with MPC 0.8',
      inputs: { mpc: 0.8, spending: 100, gap: 1000 },
      outputs: {
        multiplier: 5,
        taxMultiplier: -4,
        balanced: 1,
        change: 500,
        spendingNeeded: 200,
        taxNeeded: -250,
      },
    },
    {
      title: 'With income tax and imports',
      inputs: { mpc: 0.75, taxRate: 20, imports: 0.1, spending: 50, taxes: -20 },
      outputs: {
        multiplier: 2,
        taxMultiplier: -1.5,
        balanced: 0.5,
        fromSpending: 100,
        fromTaxes: 30,
        change: 130,
      },
    },
    {
      title: 'Balanced budget expansion',
      inputs: { mpc: 0.6, spending: 40, taxes: 40 },
      outputs: { multiplier: 2.5, change: 40 },
    },
  ],
  refusals: [{ inputs: { mpc: 0.2, imports: 0.5 }, message: 'propensity to import' }],
});
