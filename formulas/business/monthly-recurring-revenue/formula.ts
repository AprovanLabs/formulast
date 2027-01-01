import { check, defineFormula, f, sum } from 'formulast';
import { money, pct } from '../_shared/fields';

const MONTHS = { monthly: 1, quarterly: 3, annually: 12 };

export default defineFormula({
  title: 'Monthly recurring revenue',
  summary: 'Totals subscription plans into monthly and annual recurring revenue.',
  about:
    'Monthly recurring revenue (MRR) is the predictable subscription revenue a business earns each month. List each plan with its price, how often it is billed, and its number of subscribers. Quarterly and annual prices are spread evenly over the months they cover. Leave out one-time fees and setup charges. Plans priced at zero add nothing, and their users are left out of the subscriber count and the average per account. The optional growth rate projects MRR twelve months ahead at a constant pace.',
  tags: [
    'mrr',
    'arr',
    'annual recurring revenue',
    'arpa',
    'arpu',
    'saas',
    'subscription',
    'run rate',
    'how much recurring revenue',
  ],
  equation:
    'MRR = Σ price ÷ months billed × subscribers\nARR = MRR × 12\nARPA = MRR ÷ paying subscribers',
  inputs: {
    plans: f.table({
      label: 'Plans',
      min: 1,
      max: 50,
      columns: {
        name: f.text({ label: 'Plan', maxLength: 60, default: '' }),
        price: f.money({ label: 'Price', min: 0, max: 1e9 }),
        billing: f.choice({
          label: 'Billed',
          default: 'monthly',
          options: { monthly: 'Monthly', quarterly: 'Quarterly', annually: 'Annually' },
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
    subscribers: f.integer({ label: 'Paying subscribers' }),
    arpa: money('Average revenue per paying account'),
    projected: money('MRR in 12 months'),
    breakdown: f.table({
      label: 'MRR by plan',
      columns: { plan: f.text({ label: 'Plan' }), monthly: money('MRR'), share: pct('Share') },
    }),
  },
  compute: ({ plans, growth }) => {
    const rows = plans.map((p, i) => ({
      plan: p.name.trim() || `Plan ${i + 1}`,
      monthly: (p.price / MONTHS[p.billing]) * p.subscribers,
    }));
    const mrr = sum(rows.map((r) => r.monthly));
    check(mrr > 0, 'Add at least one paid plan with subscribers.', 'plans');
    const subscribers = sum(plans.map((p) => (p.price > 0 ? p.subscribers : 0)));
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
          { name: 'Starter', price: 29, subscribers: 400 },
          { name: 'Pro', price: 99, subscribers: 150 },
          { name: 'Pro annual', price: 990, billing: 'annually', subscribers: 120 },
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
      title: 'Single plan',
      inputs: {
        plans: [{ name: 'Team', price: 300, subscribers: 10 }],
        growth: 0,
      },
      outputs: { mrr: 3000, arr: 36000 },
    },
    {
      title: 'With a free plan',
      inputs: {
        plans: [
          { name: 'Pro', price: 50, subscribers: 100 },
          { name: 'Free', price: 0, subscribers: 900 },
        ],
        growth: 0,
      },
      outputs: { mrr: 5000, subscribers: 100, arpa: 50 },
    },
    {
      title: 'Quarterly and annual contracts',
      inputs: {
        plans: [
          { name: 'Business', price: 1500, billing: 'quarterly', subscribers: 8 },
          { name: 'Enterprise', price: 24000, billing: 'annually', subscribers: 3 },
        ],
      },
      outputs: {
        mrr: 10000,
        arr: 120000,
        subscribers: 11,
        arpa: 909.0909091,
        breakdown: [
          { monthly: 4000, share: 40 },
          { monthly: 6000, share: 60 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { plans: [{ name: 'Free', price: 0, subscribers: 10 }] },
      message: 'paid plan',
    },
  ],
});
