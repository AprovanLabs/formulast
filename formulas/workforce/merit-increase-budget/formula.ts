import { check, defineFormula, f, sum } from 'formulast';
import { amount, EMPLOYMENT, money, name, named, pct } from '../_shared/common';

const GROUPS = [
  { group: 'Outstanding', people: 8, salary: 85000, raise: 6 },
  { group: 'Exceeds expectations', people: 20, salary: 80000, raise: 4.5 },
  { group: 'Meets expectations', people: 45, salary: 76000, raise: 3 },
  { group: 'Needs improvement', people: 7, salary: 72000, raise: 0 },
];

export default defineFormula({
  title: 'Merit increase budget',
  summary:
    'Totals the cost of merit raises across performance groups and compares it with the available budget.',
  about:
    'Enter each performance group with its headcount, average salary, and planned raise. The result is the annualized cost of the raises and the payroll after them. Against a budget set as a share of current payroll, it shows what is left over and the factor that would scale every raise to spend the budget exactly. If raises start partway through the fiscal year, the in-year cost counts only the months they are paid. Add a burden rate to include payroll taxes and benefits that rise with salary.',
  tags: [
    'merit budget',
    'merit matrix',
    'salary increase budget',
    'pay for performance',
    'raise pool',
    'compensation',
    'annual review',
  ],
  equation:
    'spend = Σ people × average salary × raise\naverage raise = spend ÷ current payroll\nscale to fit = budget ÷ spend\nin-year cost = spend × months paid ÷ 12 × (1 + burden)',
  caution: EMPLOYMENT,
  inputs: {
    groups: f.table({
      label: 'Performance groups',
      min: 1,
      max: 30,
      columns: {
        group: name('Group'),
        people: f.integer({ label: 'People', min: 0, max: 1e6 }),
        salary: amount('Average salary', { max: 1e8 }),
        raise: f.percent({ label: 'Raise', min: 0, max: 100 }),
      },
    }),
    budget: f.percent({ label: 'Budget as a share of payroll', min: 0, max: 100, default: 3.5 }),
    months: f.integer({
      label: 'Months paid this fiscal year',
      unit: 'months',
      min: 1,
      max: 12,
      default: 12,
    }),
    burden: f.percent({ label: 'Burden on raises', min: 0, max: 200, default: 0, advanced: true }),
  },
  outputs: {
    spend: money('Annual cost of raises'),
    average: pct('Average raise', 2),
    pool: money('Budget'),
    left: money('Budget remaining'),
    scale: f.optional(f.number({ label: 'Factor to fit the budget', decimals: 3 })),
    before: money('Current payroll'),
    after: money('New payroll'),
    inYear: f.optional(money('Cost this fiscal year with burden')),
    breakdown: f.table({
      label: 'By group',
      columns: {
        group: f.text({ label: 'Group' }),
        each: money('Raise each'),
        salary: money('New salary'),
        spend: money('Group cost'),
        share: pct('Share of spend'),
        fitted: f.optional(pct('Raise fitted to budget', 2)),
      },
    }),
  },
  compute: ({ groups, budget, months, burden }) => {
    const rows = groups.map((g, i) => {
      const base = g.people * g.salary;
      const each = (g.salary * g.raise) / 100;
      return { ...g, group: named(g.group, i, 'Group'), base, each, spend: each * g.people };
    });
    const before = sum(rows.map((r) => r.base));
    check(before > 0, 'Enter at least one group with people and a salary.', 'groups');
    const spend = sum(rows.map((r) => r.spend));
    const pool = (before * budget) / 100;
    const scale = spend > 0 ? pool / spend : null;
    return {
      spend,
      average: (spend / before) * 100,
      pool,
      left: pool - spend,
      scale,
      before,
      after: before + spend,
      inYear: months < 12 || burden > 0 ? ((spend * months) / 12) * (1 + burden / 100) : null,
      breakdown: rows.map((r) => ({
        group: r.group,
        each: r.each,
        salary: r.salary + r.each,
        spend: r.spend,
        share: spend > 0 ? (r.spend / spend) * 100 : 0,
        fitted: scale === null ? null : r.raise * scale,
      })),
    };
  },
  examples: [
    {
      title: 'Four rating levels, 80 people',
      inputs: { groups: GROUPS },
      // payroll 6,204,000; spend 40,800 + 72,000 + 102,600 = 215,400
      outputs: {
        spend: 215400,
        before: 6204000,
        after: 6419400,
        pool: 217140,
        left: 1740,
        average: 3.471954,
        scale: 1.008078,
      },
    },
    {
      title: 'Mid-year raises with burden',
      inputs: {
        groups: [{ group: 'All staff', people: 10, salary: 60000, raise: 5 }],
        budget: 4,
        months: 6,
        burden: 20,
      },
      outputs: {
        spend: 30000,
        left: -6000,
        scale: 0.8,
        inYear: 18000,
        breakdown: [{ each: 3000, salary: 63000, fitted: 4 }],
      },
    },
  ],
  refusals: [
    {
      inputs: { groups: [{ group: 'A', people: 0, salary: 50000, raise: 3 }] },
      message: 'at least one group',
    },
  ],
});
