import { check, defineFormula, f } from 'formulast';
import { count, num, pct } from '../_shared/fields';

export default defineFormula({
  title: 'SaaS churn rate',
  summary:
    'Calculates monthly and annual customer churn and the average customer lifetime it implies.',
  about:
    'Churn is the share of customers at the start of a month who cancel during it. Customers who both join and leave within the same month are left out of this simple measure. Annual churn compounds the monthly rate, so 5% a month loses about 46% over a year. The projection follows today’s customers forward at a constant churn rate, without new sign-ups. In practice churn often falls as customers stay longer.',
  tags: [
    'churn',
    'churn rate',
    'retention',
    'saas',
    'attrition',
    'customer lifetime',
    'subscription',
    'logo churn',
    'how many customers am i losing',
  ],
  equation:
    'monthly churn = customers lost ÷ customers at start\nannual churn = 1 − (1 − monthly churn)¹²\naverage lifetime = 1 ÷ monthly churn',
  inputs: {
    start: count('Customers at start of month', 1),
    lost: count('Customers lost during month'),
    added: f.integer({ label: 'New customers during month', min: 0, max: 1e10, default: 0 }),
  },
  outputs: {
    monthly: pct('Monthly churn', 2),
    annual: pct('Annualized churn'),
    retention: pct('Monthly retention', 2),
    lifetime: f.optional(num('Average customer lifetime', 1, 'months')),
    end: f.integer({ label: 'Customers at end of month' }),
    growth: pct('Net customer growth', 2),
    cohort: f.table({
      label: 'Cohort projection',
      columns: { month: f.integer({ label: 'Month' }), remaining: num('Customers remaining', 0) },
    }),
  },
  chart: {
    type: 'line',
    table: 'cohort',
    x: 'month',
    y: ['remaining'],
    title: 'How today’s customers thin out',
  },
  compute: ({ start, lost, added }) => {
    check(lost <= start, 'Customers lost cannot exceed customers at the start.', 'lost');
    const c = lost / start;
    return {
      monthly: c * 100,
      annual: (1 - (1 - c) ** 12) * 100,
      retention: (1 - c) * 100,
      lifetime: c > 0 ? 1 / c : null,
      end: start - lost + added,
      growth: ((added - lost) / start) * 100,
      cohort: Array.from({ length: 25 }, (_, month) => ({
        month,
        remaining: start * (1 - c) ** month,
      })),
    };
  },
  examples: [
    {
      title: 'Growing subscription app',
      inputs: { start: 2000, lost: 60, added: 150 },
      outputs: {
        monthly: 3,
        annual: 30.6157639,
        retention: 97,
        lifetime: 33.33333333,
        end: 2090,
        growth: 4.5,
      },
    },
    {
      title: 'No churn',
      inputs: { start: 500, lost: 0, added: 20 },
      outputs: { monthly: 0, lifetime: null, growth: 4 },
    },
  ],
  refusals: [{ inputs: { start: 10, lost: 11 }, message: 'cannot exceed' }],
});
