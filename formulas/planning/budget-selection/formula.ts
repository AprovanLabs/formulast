import { check, defineFormula, f, formatNumber, plural, seeded } from 'formulast';
import { fixed, uniqueNames } from '../_shared/w2-solvers-common';
import { knapsack } from './knapsack';

const MOST = 100;
const BIG = 1e10;

type Item = { name: string; cost: number; value: number; required?: boolean };
const items = (rows: [string, number, number, boolean?][]): Item[] =>
  rows.map(([name, cost, value, required]) => ({ name, cost, value, required: !!required }));

const home = items([
  ['Replace windows', 8400, 70],
  ['Attic insulation', 2350, 55],
  ['Heat pump', 11200, 90],
  ['New front door', 1850, 22],
  ['Deck repair', 3200, 35],
  ['Solar panels', 14500, 80],
  ['Smart thermostat', 320, 12],
  ['Paint exterior', 5400, 45],
]);
const sprint = items([
  ['Onboarding tour', 3.5, 8, true],
  ['Dark mode', 2.25, 5],
  ['CSV export', 4.5, 9],
  ['SSO login', 6, 11],
  ['Audit log', 3.75, 6.5],
  ['Mobile layout', 5.5, 10],
  ['Keyboard shortcuts', 1.5, 3],
]);

/** Hard instances: finely grained costs with values tied to them. */
function hard(kind: number) {
  const r = seeded(kind + 7);
  return Array.from({ length: MOST }, (_, i) => {
    const cost = Math.round((1000 + r() * 9000) * 100) / 100;
    const value =
      kind === 0
        ? Math.round((cost + 1000) * 100) / 100
        : kind === 1
          ? cost
          : Math.round(r() * 1e6) / 100 + 1;
    return { name: `Item ${i + 1}`, cost, value };
  });
}

export default defineFormula({
  title: 'Budget selection',
  summary: 'Picks the most valuable set of items that fits within a budget.',
  about:
    'Use this to choose projects for a budget, features for a sprint, or gear for a weight limit. Each item is taken whole or left out, and the chosen set has the highest total value. Cost and value can be in any units, such as dollars, days, kilograms, or points, and may have decimals. Mark items that must be included, and optionally cap how many items are chosen. Optional items worth nothing are never chosen. When two sets are worth the same, the cheaper one usually wins. Large or awkward lists can reach the search limit; the result then gives an upper bound that no selection can beat. Items are assumed independent, so dependencies between them are not modeled.',
  tags: [
    'knapsack',
    '0/1 knapsack',
    'budget allocation',
    'project selection',
    'portfolio selection',
    'optimization',
    'capital budgeting',
    'what should i fund',
    'best value within budget',
  ],
  equation: 'maximize Σ valueᵢ · xᵢ\nsubject to Σ costᵢ · xᵢ ≤ budget, Σ xᵢ ≤ limit, xᵢ ∈ {0, 1}',
  sources: [
    {
      title: 'Kellerer, Pferschy, and Pisinger, Knapsack Problems (Springer, 2004)',
      url: 'https://doi.org/10.1007/978-3-540-24777-7',
    },
    {
      title: 'Dantzig, Discrete-Variable Extremum Problems, Operations Research 5 (1957)',
      url: 'https://doi.org/10.1287/opre.5.2.266',
    },
  ],
  inputs: {
    budget: f.number({
      label: 'Budget',
      help: 'The most the chosen items may cost in total.',
      min: 0,
      max: BIG,
    }),
    maxItems: f.optional(
      f.integer({
        label: 'Most items to choose',
        help: 'Counts must-include items too. Leave empty for no limit.',
        min: 1,
        max: MOST,
      }),
    ),
    items: f.table({
      label: 'Items',
      min: 1,
      max: MOST,
      columns: {
        name: f.text({ label: 'Item', maxLength: 60 }),
        cost: f.number({ label: 'Cost', min: 0, max: BIG }),
        value: f.number({ label: 'Value', min: 0, max: BIG }),
        required: f.boolean({ label: 'Must include', default: false }),
      },
    }),
  },
  outputs: {
    totalValue: f.number({ label: 'Total value' }),
    totalCost: f.number({ label: 'Total cost' }),
    leftover: f.number({ label: 'Budget left' }),
    used: f.optional(f.percent({ label: 'Budget used', decimals: 1 })),
    count: f.integer({ label: 'Items chosen' }),
    optimal: f.boolean({ label: 'Proven optimal' }),
    upperBound: f.optional(
      f.number({
        label: 'Upper bound on value',
        help: 'Shown when the search stopped early. No selection is worth more than this.',
      }),
    ),
    chosen: f.table({
      label: 'Chosen items',
      columns: {
        name: f.text({ label: 'Item' }),
        cost: f.number({ label: 'Cost' }),
        value: f.number({ label: 'Value' }),
        ratio: f.optional(f.number({ label: 'Value per cost' })),
      },
    }),
    skipped: f.table({
      label: 'Left out',
      columns: {
        name: f.text({ label: 'Item' }),
        cost: f.number({ label: 'Cost' }),
        value: f.number({ label: 'Value' }),
        reason: f.text({ label: 'Why' }),
      },
    }),
    valueBound: f.hidden(f.number({ label: 'Upper bound' })),
  },
  compute: ({ budget, items, maxItems }) => {
    const names = uniqueNames(
      items.map((i) => i.name),
      'item',
      'items',
    );
    const money = fixed([budget, ...items.map((i) => i.cost)]);
    const worth = fixed(items.map((i) => i.value));
    const cap = money.to(budget);
    const cost = items.map((i) => money.to(i.cost));
    const val = items.map((i) => worth.to(i.value));
    const limit = maxItems ?? items.length;

    const take = items.map((i) => i.required);
    let spent = 0;
    let gained = 0;
    let count = 0;
    items.forEach((_, i) => {
      if (!take[i]) return;
      spent += cost[i];
      gained += val[i];
      count++;
    });
    check(
      spent <= cap,
      `The must-include items cost ${formatNumber(money.from(spent))}, more than the budget. Raise the budget or unmark some.`,
      'budget',
    );
    check(
      count <= limit,
      `${plural(count, 'item is', 'items are')} marked must include, more than the limit of ${limit}.`,
      'maxItems',
    );

    const open: number[] = [];
    items.forEach((_, i) => {
      if (!take[i] && val[i] > 0 && cost[i] <= cap - spent) open.push(i);
    });
    const pick = knapsack(
      open.map((i) => cost[i]),
      open.map((i) => val[i]),
      cap - spent,
      limit - count,
    );
    for (const j of pick.chosen) take[open[j]] = true;
    spent += pick.cost;
    gained += pick.value;
    count += pick.chosen.length;
    const bound = worth.from(gained - pick.value + pick.bound);

    const chosen = [];
    const skipped = [];
    for (let i = 0; i < items.length; i++) {
      const row = { name: names[i], cost: items[i].cost, value: items[i].value };
      if (take[i])
        chosen.push({
          ...row,
          ratio:
            row.cost > 0 && row.value / row.cost < 1e300
              ? Number((row.value / row.cost).toPrecision(4))
              : null,
        });
      else
        skipped.push({
          ...row,
          reason:
            val[i] === 0
              ? 'No value'
              : cost[i] > cap
                ? 'Over budget alone'
                : count >= limit
                  ? 'Item limit reached'
                  : 'Others give more value',
        });
    }
    return {
      totalValue: worth.from(gained),
      totalCost: money.from(spent),
      leftover: money.from(cap - spent),
      used: cap > 0 ? (100 * spent) / cap : null,
      count,
      optimal: pick.optimal,
      upperBound: pick.optimal ? null : bound,
      chosen,
      skipped,
      valueBound: bound,
    };
  },
  checks: {
    'Within budget': (o, i) => o.totalCost <= i.budget * (1 + 1e-12) + 1e-9,
    'Within the item limit': (o, i) => i.maxItems === null || o.chosen.length <= i.maxItems,
    'Required items are chosen': (o, i) => {
      const got = new Set(o.chosen.map((c) => c.name));
      return i.items.every((x) => !x.required || got.has(x.name.trim()));
    },
    'Every item appears once': (o, i) => {
      const all = [...o.chosen, ...o.skipped].map((x) => x.name);
      return all.length === i.items.length && new Set(all).size === all.length;
    },
    'Totals add up': (o) => {
      const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
      const v = o.chosen.reduce((t, x) => t + x.value, 0);
      const c = o.chosen.reduce((t, x) => t + x.cost, 0);
      return near(o.totalValue, v) && near(o.totalCost, c) && o.count === o.chosen.length;
    },
    'Bound is not below the value': (o) =>
      o.valueBound >= o.totalValue && (!o.optimal || o.valueBound === o.totalValue),
  },
  probes: [
    { budget: 250000, items: hard(0) },
    { budget: 250000, items: hard(1) },
    { budget: 250000, items: hard(2) },
    { budget: 250000, items: hard(0), maxItems: 40 },
    { budget: 250000, items: hard(2), maxItems: 30 },
    { budget: 250000, items: hard(1), maxItems: 45 },
  ],
  examples: [
    {
      title: 'Home improvements on 25,000',
      inputs: { budget: 25000, items: home },
      outputs: {
        totalValue: 259,
        totalCost: 24320,
        leftover: 680,
        count: 6,
        optimal: true,
        chosen: [
          'Attic insulation',
          'Heat pump',
          'New front door',
          'Deck repair',
          'Smart thermostat',
          'Paint exterior',
        ].map((name) => ({ name })),
      },
    },
    {
      title: 'Same budget, at most three projects',
      inputs: { budget: 25000, items: home, maxItems: 3 },
      outputs: {
        totalValue: 215,
        totalCost: 21950,
        count: 3,
        chosen: ['Replace windows', 'Attic insulation', 'Heat pump'].map((name) => ({ name })),
      },
    },
    {
      title: 'Sprint days with one must-have',
      inputs: { budget: 13.25, items: sprint },
      outputs: {
        totalValue: 27,
        totalCost: 13.25,
        leftover: 0,
        chosen: ['Onboarding tour', 'Dark mode', 'SSO login', 'Keyboard shortcuts'].map((name) => ({
          name,
        })),
      },
    },
    {
      title: 'Ten items, budget of 165',
      inputs: {
        budget: 165,
        items: items([
          ['A', 23, 92],
          ['B', 31, 57],
          ['C', 29, 49],
          ['D', 44, 68],
          ['E', 53, 60],
          ['F', 38, 43],
          ['G', 63, 67],
          ['H', 85, 84],
          ['I', 89, 87],
          ['J', 82, 72],
        ]),
      },
      outputs: { totalValue: 309, totalCost: 165, count: 5, optimal: true },
    },
    {
      title: 'Nothing fits',
      inputs: {
        budget: 50,
        items: items([
          ['Desk', 240, 6],
          ['Chair', 180, 5],
        ]),
      },
      outputs: { totalValue: 0, count: 0, leftover: 50, chosen: [] },
    },
  ],
  refusals: [
    { inputs: { budget: 3, items: sprint }, message: 'more than the budget' },
    {
      inputs: {
        budget: 10,
        items: items([
          ['A', 1, 1],
          ['A', 2, 2],
        ]),
      },
      message: 'Two entries',
    },
  ],
});
