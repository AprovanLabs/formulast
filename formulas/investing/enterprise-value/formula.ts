import { defineFormula, f } from 'formulast';
import { ADVICE, amount, extra, MAX, money, times } from '../_shared/fields';

const opt = (label: string, min = 0) => f.optional(f.money({ label, min, max: MAX }));

export default defineFormula({
  title: 'Enterprise value',
  summary: 'Calculates enterprise value and the valuation multiples built on it.',
  about:
    'Enterprise value approximates the price of buying a whole business: the market value of its shares plus debt and other senior claims, minus cash. Because it is independent of how the company is financed, multiples such as EV/EBITDA and EV/revenue compare companies with different debt loads. Add net income to see the price-to-earnings ratio alongside. Multiples are left blank when earnings are zero or negative.',
  tags: [
    'ev',
    'enterprise value',
    'ev/ebitda',
    'ev/sales',
    'valuation',
    'multiples',
    'market cap',
    'p/e ratio',
    'net debt',
    'is this stock expensive',
  ],
  equation:
    'market cap = share price × shares\nEV = market cap + debt + preferred stock + minority interest − cash\nEV/EBITDA = EV ÷ EBITDA\nP/E = market cap ÷ net income',
  caution: ADVICE,
  inputs: {
    price: f.money({ label: 'Share price', min: 0.01, max: 1e8 }),
    shares: f.number({ label: 'Diluted shares outstanding', unit: 'shares', min: 1, max: 1e13 }),
    debt: amount('Total debt'),
    cash: amount('Cash and equivalents'),
    ebitda: opt('EBITDA', -MAX),
    revenue: opt('Revenue'),
    netIncome: f.optional(f.money({ label: 'Net income', min: -MAX, max: MAX, advanced: true })),
    preferred: extra('Preferred stock', undefined, true),
    minority: extra('Minority interest', undefined, true),
  },
  outputs: {
    ev: money('Enterprise value'),
    marketCap: money('Market capitalization'),
    netDebt: money('Net debt'),
    evEbitda: f.optional(times('EV/EBITDA')),
    evRevenue: f.optional(times('EV/revenue')),
    debtEbitda: f.optional(times('Net debt/EBITDA')),
    pe: f.optional(times('Price/earnings')),
  },
  compute: (i) => {
    const marketCap = i.price * i.shares;
    const netDebt = i.debt - i.cash;
    const ev = marketCap + netDebt + i.preferred + i.minority;
    const over = (top: number, x: number | null) => (x !== null && x > 0 ? top / x : null);
    return {
      ev,
      marketCap,
      netDebt,
      evEbitda: over(ev, i.ebitda),
      evRevenue: over(ev, i.revenue),
      debtEbitda: over(netDebt, i.ebitda),
      pe: over(marketCap, i.netIncome),
    };
  },
  examples: [
    {
      title: 'Small manufacturer',
      inputs: {
        price: 40,
        shares: 50000,
        debt: 800000,
        cash: 300000,
        ebitda: 250000,
        revenue: 1250000,
        netIncome: 100000,
      },
      outputs: {
        ev: 2500000,
        marketCap: 2000000,
        netDebt: 500000,
        evEbitda: 10,
        evRevenue: 2,
        debtEbitda: 2,
        pe: 20,
      },
    },
    {
      title: 'Net cash and losses',
      inputs: {
        price: 10,
        shares: 1000000,
        debt: 0,
        cash: 2000000,
        ebitda: -500000,
        revenue: 4000000,
        preferred: 1000000,
        minority: 500000,
        netIncome: null,
      },
      outputs: { ev: 9500000, netDebt: -2000000, evEbitda: null, evRevenue: 2.375, pe: null },
    },
  ],
});
