import { defineFormula, f, sum } from 'formulast';
import { nameOf } from '../_shared/common';

const PER_YEAR = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };

export default defineFormula({
  title: 'Subscription cost',
  summary:
    'Adds up subscriptions billed on different schedules into monthly, yearly, and multi-year totals.',
  about:
    'List streaming services, apps, memberships, and anything else that renews automatically. Each is converted to a yearly figure, counting 52 weekly or 12 monthly charges, and the monthly total is a twelfth of that. The projection assumes prices stay flat. The chart shows which ones take the largest share.',
  tags: [
    'subscriptions',
    'recurring payments',
    'streaming',
    'memberships',
    'monthly expenses',
    'budget',
    'annual cost',
    'how much do i spend a month',
  ],
  equation: 'yearly = price × charges per year\nmonthly = yearly ÷ 12',
  inputs: {
    subscriptions: f.table({
      label: 'Subscriptions',
      min: 1,
      max: 50,
      columns: {
        name: f.text({ label: 'Service', maxLength: 60, default: '' }),
        price: f.money({ label: 'Price', min: 0, max: 1e7 }),
        billing: f.choice({
          label: 'Billed every',
          options: {
            monthly: 'Month',
            yearly: 'Year',
            weekly: 'Week',
            quarterly: 'Quarter',
          },
        }),
      },
    }),
    years: f.integer({ label: 'Years to project', min: 1, max: 50, default: 5 }),
  },
  outputs: {
    monthly: f.money({ label: 'Per month' }),
    yearly: f.money({ label: 'Per year' }),
    daily: f.money({ label: 'Per day' }),
    projected: f.money({ label: 'Over the projected years' }),
    breakdown: f.table({
      label: 'Cost by service',
      columns: {
        name: f.text({ label: 'Service' }),
        yearly: f.money({ label: 'Per year' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'breakdown',
    x: 'name',
    y: ['yearly'],
    title: 'Yearly cost by service',
  },
  compute: ({ subscriptions, years }) => {
    const rows = subscriptions.map((s, i) => ({
      name: nameOf(s.name, i, 'Service'),
      yearly: s.price * PER_YEAR[s.billing],
      i,
    }));
    rows.sort((a, b) => b.yearly - a.yearly || a.i - b.i);
    const yearly = sum(rows.map((r) => r.yearly));
    return {
      monthly: yearly / 12,
      yearly,
      daily: yearly / 365,
      projected: yearly * years,
      breakdown: rows.map((r) => ({
        name: r.name,
        yearly: r.yearly,
        share: yearly > 0 ? (r.yearly / yearly) * 100 : 0,
      })),
    };
  },
  examples: [
    {
      title: 'Household subscriptions',
      inputs: {
        subscriptions: [
          { name: 'Video', price: 15, billing: 'monthly' },
          { name: 'Music', price: 11, billing: 'monthly' },
          { name: 'Storage', price: 100, billing: 'yearly' },
          { name: 'Gym', price: 40, billing: 'monthly' },
        ],
      },
      outputs: {
        yearly: 892,
        monthly: 74.333333,
        projected: 4460,
        breakdown: [
          { name: 'Gym', yearly: 480 },
          { yearly: 180 },
          { yearly: 132 },
          { yearly: 100 },
        ],
      },
    },
    {
      title: 'Weekly and quarterly',
      inputs: {
        years: 10,
        subscriptions: [
          { name: 'Paper', price: 5, billing: 'weekly' },
          { name: 'Box', price: 30, billing: 'quarterly' },
        ],
      },
      outputs: { yearly: 380, projected: 3800 },
    },
  ],
});
