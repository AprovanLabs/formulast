import { check, defineFormula, f, sum } from 'formulast';
import { money, pct } from '../_shared/fields';

const PER_MONTH = { monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

export default defineFormula({
  title: 'Monthly recurring revenue',
  summary: 'Totals subscription plans into monthly and annual recurring revenue.',
  about:
    'Monthly recurring revenue (MRR) is the predictable subscription revenue a business earns each month. Quarterly and annual plans are spread evenly across their months. List each plan with its price per billing period and number of subscribers. Leave out one-time fees and setup charges. The optional growth rate projects MRR twelve months ahead at a constant pace.',
  tags: [
    'mrr',
    'arr',
    'annual recurring revenue',
    'arpa',
    'arpu',
    'saas',
    'subscription',
    'run rate',
  ],
  equation:
    'MRR = Σ price × subscribers ÷ months per billing period\nARR = MRR × 12\nARPA = MRR ÷ subscribers',
  inputs: {
    plans: f.table({
      label: 'Plans',
      min: 1,
      max: 50,
      columns: {
        name: f.text({ label: 'Plan', maxLength: 60 }),
        price: f.money({ label: 'Price', min: 0, max: 1e9 }),
        billing: f.choice({
          label: 'Billed',
          options: { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' },
        }),
        subscribers: f.integer({ label: 'Subscribers', min: 0, max: 1e9 }),
      },
    }),
    growth: f.percent({
      label: 'Expected monthly growth',
      min: -50,
      max: 100,
      default: 0,
      step: 0.5,
    }),
  },
  outputs: {
    mrr: money('Monthly recurring revenue'),
    arr: money('Annual recurring revenue'),
    subscribers: f.integer({ label: 'Total subscribers' }),
    arpa: money('Average monthly revenue per account'),
    projected: money('MRR in 12 months'),
    breakdown: f.table({
      label: 'MRR by plan',
      columns: { plan: f.text({ label: 'Plan' }), monthly: money('MRR'), share: pct('Share') },
    }),
  },
  compute: ({ plans, growth }) => {
    const rows = plans.map((p, i) => ({
      plan: p.name.trim() || `Plan ${i + 1}`,
      monthly: p.price * p.subscribers * PER_MONTH[p.billing],
    }));
    const mrr = sum(rows.map((r) => r.monthly));
    check(mrr > 0, 'Add at least one paid plan with subscribers.', 'plans');
    const subscribers = sum(plans.map((p) => p.subscribers));
    return {
      mrr,
      arr: mrr * 12,
      subscribers,
      arpa: mrr / subscribers,
      projected: mrr * (1 + growth / 100) ** 12,
      breakdown: rows.map((r) => ({ ...r, share: (r.monthly / mrr) * 100 })),
    };
  },
  examples: [
    {
      title: 'Three plans',
      inputs: {
        plans: [
          { name: 'Starter', price: 29, billing: 'monthly', subscribers: 400 },
          { name: 'Pro', price: 99, billing: 'monthly', subscribers: 150 },
          { name: 'Pro annual', price: 990, billing: 'yearly', subscribers: 120 },
        ],
        growth: 5,
      },
      outputs: {
        mrr: 36350,
        arr: 436200,
        subscribers: 670,
        arpa: 54.25373134,
        projected: 65279.37745,
      },
    },
    {
      title: 'Quarterly billing',
      inputs: { plans: [{ name: 'Team', price: 900, billing: 'quarterly', subscribers: 10 }] },
      outputs: { mrr: 3000, arr: 36000 },
    },
  ],
  refusals: [
    {
      inputs: { plans: [{ name: 'Free', price: 0, billing: 'monthly', subscribers: 10 }] },
      message: 'paid plan',
    },
  ],
});
