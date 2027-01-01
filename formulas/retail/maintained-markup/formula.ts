import { check, defineFormula, f } from 'formulast';
import { cash, pct } from '../_shared/fields';

const plan = { mode: 'plan' };
const share = (label: string, help?: string, advanced?: boolean) =>
  f.percent({ label, help, min: 0, max: 100, default: 0, advanced, when: plan });

export default defineFormula({
  title: 'Initial and maintained markup',
  summary:
    'Finds the opening markup needed to cover markdowns and shrink, or the markup a plan will keep.',
  about:
    'In retail, markup is stated as a percentage of the retail price. Initial markup is set when goods are first priced. Maintained markup is what remains after markdowns, employee discounts, and shortages, measured against net sales. Plan forward from your expenses and profit goal to find the initial markup you need, or check what an existing initial markup will leave. All inputs except initial markup are percentages of net sales. Gross margin equals maintained markup plus cash discounts from vendors minus alteration costs. Freight-in is treated as part of the cost of goods.',
  tags: [
    'maintained markup',
    'initial markup',
    'imu',
    'mmu',
    'retail reductions',
    'retail math',
    'markup planning',
    'cumulative markup',
  ],
  equation:
    'maintained markup = expenses + profit + alterations − cash discounts\ninitial markup = (maintained markup + reductions) ÷ (100% + reductions)\nmaintained markup = initial markup − reductions × (100% − initial markup)',
  sources: [
    {
      title: 'Cotton Incorporated: Retail Math for Profit',
      url: 'https://cottonworks.com/wp-content/uploads/2024/10/CottonInc_RetailMath_FullBooklet.pdf',
    },
  ],
  headline: { mode: { check: 'maintained' } },
  inputs: {
    mode: f.choice({
      label: 'Find',
      default: 'plan',
      options: {
        plan: 'Initial markup needed',
        check: 'Maintained markup from a given initial markup',
      },
    }),
    expenses: f.percent({ label: 'Operating expenses', min: 0, max: 100, default: 30, when: plan }),
    profit: f.percent({ label: 'Profit goal', min: -50, max: 100, default: 5, when: plan }),
    given: f.percent({
      label: 'Initial markup',
      min: 0,
      max: 99,
      default: 55,
      when: { mode: 'check' },
    }),
    markdowns: f.percent({ label: 'Markdowns', min: 0, max: 200 }),
    shrink: f.percent({ label: 'Shortages and shrink', min: 0, max: 100, default: 0 }),
    discounts: f.percent({
      label: 'Employee and other discounts',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
    }),
    alterations: share('Alteration and workroom costs', undefined, true),
    vendor: share('Cash discounts from vendors', undefined, true),
    cost: f.optional(
      f.money({
        label: 'Unit cost of an item',
        min: 0.01,
        max: 1e9,
        advanced: true,
        help: 'Optional. Prices one item at this initial markup.',
      }),
    ),
  },
  outputs: {
    initial: f.percent({ label: 'Initial markup', decimals: 2 }),
    maintained: f.percent({ label: 'Maintained markup', decimals: 2 }),
    gross: f.optional(f.percent({ label: 'Gross margin', decimals: 2 })),
    reductions: pct('Total reductions'),
    onCost: pct('Initial markup on cost'),
    retailPrice: f.optional(cash('Opening retail price')),
  },
  compute: (i) => {
    const R = i.markdowns + i.shrink + i.discounts;
    const planning = i.mode === 'plan';
    const maintained = planning
      ? i.expenses + i.profit + i.alterations - i.vendor
      : i.given - (R * (100 - i.given)) / 100;
    check(maintained < 100, 'Expenses and profit must total less than 100% of sales.', 'expenses');
    const initial = planning ? (100 * (maintained + R)) / (100 + R) : i.given;
    check(initial > -1000, 'These figures give an impossible markup.', 'profit');
    return {
      initial,
      maintained,
      gross: planning ? i.expenses + i.profit : null,
      reductions: R,
      onCost: (100 * initial) / (100 - initial),
      retailPrice: i.cost === null ? null : i.cost / (1 - initial / 100),
    };
  },
  examples: [
    {
      title: 'Seasonal plan',
      inputs: { expenses: 35, profit: 10, markdowns: 8, shrink: 2, cost: 20 },
      outputs: { initial: 50, maintained: 45, gross: 45, onCost: 100, retailPrice: 40 },
    },
    {
      title: 'With alterations and vendor discounts',
      inputs: { expenses: 30, profit: 8, markdowns: 15, shrink: 2, alterations: 1, vendor: 2 },
      outputs: { initial: 46.15384615, maintained: 37, gross: 38 },
    },
    {
      title: 'Checking a 55% markup',
      inputs: { mode: 'check', given: 55, markdowns: 18, shrink: 2 },
      outputs: { maintained: 46, reductions: 20 },
    },
  ],
  refusals: [{ inputs: { expenses: 80, profit: 30, markdowns: 5 }, message: 'less than 100%' }],
});
