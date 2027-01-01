import { defineFormula, f } from 'formulast';
import { amount, extra, money, num } from '../_shared/fields';

const LIMIT = 120;

export default defineFormula({
  title: 'Startup runway',
  summary: 'Projects how many months a company’s cash lasts as revenue and spending change.',
  about:
    'Runway is the time until cash runs out. The simple figure divides cash by this month’s net burn. The projection lets revenue and expenses grow each month, which shows whether the company reaches profitability before the money is gone. The first projected month uses the figures entered. The model looks ten years ahead and ignores one-off payments and fundraising.',
  tags: [
    'runway',
    'burn rate',
    'cash burn',
    'net burn',
    'default alive',
    'startup',
    'cash flow',
    'fundraising',
    'how long will my cash last',
  ],
  equation:
    'net burn = monthly expenses − monthly revenue\nsimple runway = cash ÷ net burn\ncashₜ = cashₜ₋₁ + revenueₜ − expensesₜ',
  inputs: {
    cash: amount('Cash in the bank'),
    expenses: amount('Monthly expenses'),
    revenue: extra('Monthly revenue'),
    revenueGrowth: f.percent({
      label: 'Revenue growth per month',
      min: -50,
      max: 50,
      default: 0,
      step: 0.5,
    }),
    expenseGrowth: f.percent({
      label: 'Expense growth per month',
      min: -50,
      max: 50,
      default: 0,
      step: 0.5,
    }),
  },
  outputs: {
    runway: f.text({ label: 'Projected runway' }),
    months: f.optional(num('Months until cash runs out', 1, 'months')),
    burn: money('Net burn this month'),
    simple: f.optional(num('Runway at constant burn', 1, 'months')),
    breakeven: f.optional(f.integer({ label: 'First cash-flow-positive month' })),
    lowest: money('Lowest cash balance'),
    path: f.table({
      label: 'Cash projection',
      columns: {
        month: f.integer({ label: 'Month' }),
        balance: money('Cash'),
        flow: money('Net cash flow'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'month',
    y: ['balance'],
    title: 'Projected cash balance',
  },
  compute: ({ cash, expenses, revenue, revenueGrowth, expenseGrowth }) => {
    let bal = cash;
    let rev = revenue;
    let exp = expenses;
    let out: number | null = null;
    let breakeven: number | null = null;
    let lowest = cash;
    const all = [{ month: 0, balance: cash, flow: 0 }];
    for (let m = 1; m <= LIMIT; m++) {
      const flow = rev - exp;
      if (flow >= 0 && breakeven === null) breakeven = m;
      if (bal + flow < 0) {
        out = m - 1 + bal / -flow;
        all.push({ month: m, balance: 0, flow });
        lowest = 0;
        break;
      }
      bal += flow;
      lowest = Math.min(lowest, bal);
      all.push({ month: m, balance: bal, flow });
      rev *= 1 + revenueGrowth / 100;
      exp *= 1 + expenseGrowth / 100;
    }
    const burn = expenses - revenue;
    const shown = out === null ? Math.min(LIMIT, Math.max(24, (breakeven ?? 0) + 12)) : LIMIT;
    return {
      runway: out !== null ? `${out.toFixed(1)} months` : 'More than 10 years',
      months: out,
      burn,
      simple: burn > 0 ? cash / burn : null,
      breakeven,
      lowest,
      path: all.slice(0, shown + 1),
    };
  },
  examples: [
    {
      title: 'Seed-stage startup',
      inputs: {
        cash: 1500000,
        expenses: 150000,
        revenue: 40000,
        revenueGrowth: 6,
        expenseGrowth: 1,
      },
      outputs: {
        months: 15.21083072,
        breakeven: null,
        lowest: 0,
        burn: 110000,
        simple: 13.63636364,
      },
    },
    {
      title: 'Constant burn',
      inputs: { cash: 500000, expenses: 50000, revenue: 0, revenueGrowth: 0, expenseGrowth: 0 },
      outputs: { months: 10, runway: '10.0 months' },
    },
    {
      title: 'Reaches profitability',
      inputs: {
        cash: 2000000,
        expenses: 100000,
        revenue: 50000,
        revenueGrowth: 8,
        expenseGrowth: 0,
      },
      outputs: { months: null, breakeven: 11, lowest: 1724328.123 },
    },
  ],
});
