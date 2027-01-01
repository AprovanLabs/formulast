import { check, defineFormula, f } from 'formulast';
import { amount, count, extra, money, num } from '../_shared/fields';

export default defineFormula({
  title: 'Customer acquisition cost',
  summary:
    'Divides sales and marketing spend by new customers and shows how long it takes to earn back.',
  about:
    'Customer acquisition cost (CAC) is everything spent to win customers in a period divided by the number won. Include salaries, commissions, tools, and agency fees as well as advertising. Payback is the number of months of gross profit needed to recover that cost. When sales cycles are long, pair this period’s customers with spend from an earlier period.',
  tags: [
    'cac',
    'acquisition cost',
    'cac payback',
    'payback period',
    'cost per acquisition',
    'unit economics',
    'saas',
    'marketing',
    'what does a customer cost',
  ],
  equation:
    'CAC = (marketing + sales + other costs) ÷ new customers\npayback months = CAC ÷ (monthly revenue × gross margin)',
  inputs: {
    marketing: amount('Marketing spend'),
    sales: extra('Sales spend'),
    other: extra('Other acquisition costs'),
    customers: count('New customers', 1),
    revenue: f.optional(f.money({ label: 'Monthly revenue per customer', min: 0.01, max: 1e9 })),
    margin: f.percent({ label: 'Gross margin', min: 1, max: 100, default: 80 }),
  },
  outputs: {
    cac: money('Cost per customer'),
    spend: money('Total acquisition spend'),
    payback: f.optional(num('Payback period', 1, 'months')),
    firstYear: f.optional(money('First-year gross profit less CAC')),
  },
  compute: ({ marketing, sales, other, customers, revenue, margin }) => {
    const spend = marketing + sales + other;
    check(spend > 0, 'Enter some acquisition spend.', 'marketing');
    const cac = spend / customers;
    const m = revenue === null ? null : (revenue * margin) / 100;
    return {
      cac,
      spend,
      payback: m === null ? null : cac / m,
      firstYear: m === null ? null : m * 12 - cac,
    };
  },
  examples: [
    {
      title: 'Quarterly SaaS spend',
      inputs: {
        marketing: 40000,
        sales: 50000,
        other: 10000,
        customers: 200,
        revenue: 100,
        margin: 80,
      },
      outputs: { cac: 500, spend: 100000, payback: 6.25, firstYear: 460 },
    },
    {
      title: 'Ads only',
      inputs: { marketing: 3000, customers: 120, sales: 0, other: 0, revenue: null },
      outputs: { cac: 25, payback: null },
    },
  ],
  refusals: [{ inputs: { marketing: 0, customers: 5 }, message: 'spend' }],
});
