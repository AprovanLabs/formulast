import { check, defineFormula, f } from 'formulast';
import { count, money, owed, pct, times } from '../_shared/fields';

export default defineFormula({
  title: 'Ad campaign metrics',
  summary: 'Calculates CPM, CPC, click-through rate, cost per conversion, and return on ad spend.',
  about:
    'Enter the totals from an advertising campaign to get the standard efficiency metrics in one place. Return on ad spend (ROAS) uses revenue, so it overstates profit. Add your gross margin to see the ROAS needed to break even and the profit left after ad costs. Results depend on how conversions and revenue were attributed to the campaign.',
  tags: [
    'roas',
    'cpm',
    'cpc',
    'ctr',
    'cpa',
    'acos',
    'ppc',
    'marketing',
    'click-through rate',
    'are my ads profitable',
  ],
  equation:
    'CPM = spend ÷ impressions × 1000\nCTR = clicks ÷ impressions\nCPC = spend ÷ clicks\nCPA = spend ÷ conversions\nROAS = revenue ÷ spend\nbreak-even ROAS = 1 ÷ gross margin',
  inputs: {
    spend: owed('Ad spend'),
    impressions: count('Impressions', 1),
    clicks: count('Clicks'),
    conversions: f.integer({ label: 'Conversions', min: 0, max: 1e10, default: 0 }),
    revenue: f.optional(f.money({ label: 'Attributed revenue', min: 0, max: 1e13 })),
    margin: f.optional(f.percent({ label: 'Gross margin', min: 1, max: 100 })),
  },
  outputs: {
    roas: f.optional(times('Return on ad spend')),
    ctr: pct('Click-through rate', 2),
    cpm: money('Cost per 1,000 impressions'),
    cpc: f.optional(money('Cost per click')),
    cvr: f.optional(pct('Conversion rate', 2)),
    cpa: f.optional(money('Cost per conversion')),
    order: f.optional(money('Revenue per conversion')),
    acos: f.optional(pct('Ad cost of sales')),
    breakeven: f.optional(times('Break-even ROAS')),
    profit: f.optional(money('Profit after ad spend')),
  },
  compute: ({ spend, impressions, clicks, conversions, revenue, margin }) => {
    check(clicks <= impressions, 'Clicks cannot exceed impressions.', 'clicks');
    const div = (a: number, b: number) => (b > 0 ? a / b : null);
    return {
      roas: revenue === null ? null : revenue / spend,
      ctr: (clicks / impressions) * 100,
      cpm: (spend / impressions) * 1000,
      cpc: div(spend, clicks),
      cvr: div(conversions * 100, clicks),
      cpa: div(spend, conversions),
      order: revenue === null ? null : div(revenue, conversions),
      acos: revenue === null ? null : div(spend * 100, revenue),
      breakeven: margin === null ? null : 100 / margin,
      profit: revenue === null || margin === null ? null : (revenue * margin) / 100 - spend,
    };
  },
  examples: [
    {
      title: 'Online store campaign',
      inputs: {
        spend: 5000,
        impressions: 400000,
        clicks: 8000,
        conversions: 200,
        revenue: 20000,
        margin: 40,
      },
      outputs: {
        roas: 4,
        ctr: 2,
        cpm: 12.5,
        cpc: 0.625,
        cvr: 2.5,
        cpa: 25,
        order: 100,
        acos: 25,
        breakeven: 2.5,
        profit: 3000,
      },
    },
    {
      title: 'Awareness only',
      inputs: {
        spend: 1200,
        impressions: 300000,
        clicks: 900,
        conversions: 0,
        revenue: null,
        margin: null,
      },
      outputs: { roas: null, ctr: 0.3, cpm: 4, cpa: null },
    },
  ],
  refusals: [{ inputs: { spend: 100, impressions: 10, clicks: 20 }, message: 'cannot exceed' }],
});
