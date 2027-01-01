import { check, defineFormula, f } from 'formulast';
import { extra, MAX, money, owed, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Net revenue retention',
  summary:
    'Measures how recurring revenue from existing customers changed through upgrades, downgrades, and churn.',
  about:
    'Net revenue retention (NRR), also called net dollar retention, follows the customers you had at the start of a period and ignores anyone new. Above 100% means expansion from those customers outweighs losses. Gross revenue retention leaves expansion out and cannot exceed 100%. Use the same basis, monthly or annual recurring revenue, for every input. The figure is usually reported over twelve months. Add revenue from new customers to see the SaaS quick ratio as well.',
  tags: [
    'nrr',
    'ndr',
    'grr',
    'net dollar retention',
    'gross revenue retention',
    'expansion revenue',
    'churn',
    'saas',
    'quick ratio',
    'are customers spending more',
  ],
  equation:
    'NRR = (start + expansion − contraction − churn) ÷ start\nGRR = (start − contraction − churn) ÷ start\nSaaS quick ratio = (new + expansion) ÷ (contraction + churn)',
  inputs: {
    start: owed('Recurring revenue at start'),
    expansion: extra('Expansion'),
    contraction: extra('Contraction'),
    churned: extra('Churned'),
    added: f.optional(
      f.money({
        label: 'New customer revenue',
        help: 'Excluded from retention. Enter it, even as 0, to see the SaaS quick ratio.',
        min: 0,
        max: MAX,
      }),
    ),
  },
  outputs: {
    nrr: pct('Net revenue retention'),
    grr: pct('Gross revenue retention'),
    end: money('Revenue kept from the cohort'),
    change: money('Net change'),
    churnRate: pct('Gross revenue churn'),
    quick: f.optional(f.number({ label: 'SaaS quick ratio', decimals: 2, unit: '×' })),
  },
  compute: ({ start, expansion, contraction, churned, added }) => {
    const lost = contraction + churned;
    check(lost <= start, 'Contraction and churn cannot exceed starting revenue.', 'churned');
    const end = start + expansion - lost;
    return {
      nrr: (end / start) * 100,
      grr: ((start - lost) / start) * 100,
      end,
      change: end - start,
      churnRate: (lost / start) * 100,
      quick: added !== null && lost > 0 ? (added + expansion) / lost : null,
    };
  },
  examples: [
    {
      title: 'Expansion-led growth',
      inputs: {
        start: 1000000,
        expansion: 250000,
        contraction: 50000,
        churned: 80000,
        added: 300000,
      },
      outputs: { nrr: 112, grr: 87, end: 1120000, churnRate: 13, quick: 4.230769231 },
    },
    {
      title: 'Shrinking base',
      inputs: { start: 50000, expansion: 2000, churned: 7000, contraction: 0, added: null },
      outputs: { nrr: 90, grr: 86, change: -5000, quick: null },
    },
    {
      title: 'Retention only',
      inputs: {
        start: 1000000,
        expansion: 250000,
        contraction: 50000,
        churned: 80000,
        added: null,
      },
      outputs: { nrr: 112, grr: 87, quick: null },
    },
    {
      title: 'No new customers',
      inputs: { start: 100000, expansion: 4000, contraction: 0, churned: 8000, added: 0 },
      outputs: { nrr: 96, quick: 0.5 },
    },
  ],
  refusals: [{ inputs: { start: 100, churned: 150 }, message: 'cannot exceed' }],
});
