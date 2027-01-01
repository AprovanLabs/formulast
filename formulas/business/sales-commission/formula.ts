import { check, defineFormula, f } from 'formulast';
import { amount, extra, MAX, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Tiered sales commission',
  summary:
    'Calculates commission across sales tiers, either marginally or at the top rate reached.',
  about:
    'Define each tier by the sales amount where it starts and the rate paid from there. With marginal tiers, each rate applies only to the sales inside its band, like income tax brackets. With the retroactive method, the rate of the highest tier reached applies to all sales. Sales below the first tier earn nothing, which acts as a threshold. Add base pay to see total earnings.',
  tags: [
    'commission',
    'sales commission',
    'tiered commission',
    'accelerator',
    'quota',
    'ote',
    'compensation',
    'marginal commission',
    'how much commission do i earn',
  ],
  equation:
    'marginal: commission = Σ sales in tier × tier rate\nretroactive: commission = total sales × rate of highest tier reached\neffective rate = commission ÷ sales',
  inputs: {
    sales: amount('Total sales'),
    tiers: f.table({
      label: 'Tiers',
      help: 'Each rate applies only to sales inside its band.',
      follows: {
        method: {
          retroactive: { help: 'The rate of the highest tier reached applies to all sales.' },
        },
      },
      min: 1,
      max: 20,
      columns: {
        from: f.money({ label: 'Sales from', min: 0, max: MAX }),
        rate: f.percent({ label: 'Rate', min: 0, max: 100 }),
      },
    }),
    method: f.choice({
      label: 'Method',
      default: 'marginal',
      options: { marginal: 'Marginal (per band)', retroactive: 'Retroactive (all sales)' },
    }),
    base: extra('Base pay'),
  },
  outputs: {
    commission: money('Commission'),
    effective: pct('Effective rate', 2),
    topRate: pct('Rate on the next dollar', 2),
    total: money('Total earnings'),
    breakdown: f.table({
      label: 'Commission by tier',
      columns: {
        start: money('From'),
        rate: pct('Rate', 2),
        inTier: money('Sales counted'),
        earned: money('Earned'),
      },
    }),
  },
  compute: ({ sales, tiers, method, base }) => {
    const t = tiers.slice().sort((a, b) => a.from - b.from);
    for (let i = 1; i < t.length; i++)
      check(t[i].from > t[i - 1].from, 'Two tiers start at the same amount.', 'tiers');
    let reached = -1;
    t.forEach((x, i) => {
      if (sales >= x.from) reached = i;
    });
    const breakdown = t.map((x, i) => {
      const end = i + 1 < t.length ? t[i + 1].from : Infinity;
      const inTier =
        method === 'marginal'
          ? Math.max(0, Math.min(sales, end) - x.from)
          : i === reached
            ? sales
            : 0;
      return { start: x.from, rate: x.rate, inTier, earned: (inTier * x.rate) / 100 };
    });
    const commission = breakdown.reduce((s, r) => s + r.earned, 0);
    return {
      commission,
      effective: sales > 0 ? (commission / sales) * 100 : 0,
      topRate: reached < 0 ? 0 : t[reached].rate,
      total: base + commission,
      breakdown,
    };
  },
  examples: [
    {
      title: 'Three marginal tiers',
      inputs: {
        sales: 250000,
        tiers: [
          { from: 0, rate: 5 },
          { from: 100000, rate: 8 },
          { from: 200000, rate: 12 },
        ],
        base: 50000,
      },
      outputs: {
        commission: 19000,
        effective: 7.6,
        topRate: 12,
        total: 69000,
        breakdown: [{ earned: 5000 }, { earned: 8000 }, { earned: 6000 }],
      },
    },
    {
      title: 'Retroactive',
      inputs: {
        sales: 150000,
        tiers: [
          { from: 0, rate: 5 },
          { from: 100000, rate: 8 },
          { from: 200000, rate: 12 },
        ],
        method: 'retroactive',
        base: 0,
      },
      outputs: { commission: 12000, effective: 8 },
    },
    {
      title: 'Below threshold',
      inputs: { sales: 8000, tiers: [{ from: 10000, rate: 10 }], base: 0 },
      outputs: { commission: 0, topRate: 0 },
    },
  ],
  refusals: [
    {
      inputs: {
        sales: 10,
        tiers: [
          { from: 0, rate: 5 },
          { from: 0, rate: 8 },
        ],
      },
      message: 'same amount',
    },
  ],
});
