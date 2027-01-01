import { check, defineFormula, f } from 'formulast';
import { ADVICE, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Investment fee drag',
  summary: 'Shows how much of a portfolio’s growth is lost to fund fees over time.',
  about:
    'An annual expense ratio or advisory fee looks small, but it also removes the growth that money would have earned. This compares the same investment with no fees, with your fee, and with an alternative fee. Each year the balance grows at the gross return less the fee, and contributions arrive at year end. The cost shown includes both fees paid and the growth they displaced. Returns are assumed constant and taxes are ignored.',
  tags: [
    'expense ratio',
    'fees',
    'fund fees',
    'management fee',
    'advisory fee',
    'fee drag',
    'index fund',
    'etf',
    'how much do fees cost me',
  ],
  equation:
    'balanceₜ = balanceₜ₋₁ × (1 + r − fee) + contribution\ncost of fees = balance without fees − balance with fees',
  sources: [
    {
      title: 'U.S. SEC, How Fees and Expenses Affect Your Investment Portfolio',
      url: 'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/updated',
    },
  ],
  caution: ADVICE,
  inputs: {
    start: f.money({ label: 'Starting balance', min: 0, max: 1e11 }),
    yearly: f.money({ label: 'Added each year', min: 0, max: 1e10, default: 0 }),
    gross: f.percent({
      label: 'Annual return before fees',
      min: -20,
      max: 30,
      step: 0.5,
      default: 7,
    }),
    fee: f.percent({ label: 'Annual fee', min: 0, max: 10, step: 0.05 }),
    other: f.percent({
      label: 'Alternative annual fee',
      min: 0,
      max: 10,
      step: 0.05,
      default: 0.05,
    }),
    years: f.integer({ label: 'Time invested', unit: 'years', min: 1, max: 70, default: 30 }),
  },
  outputs: {
    cost: money('Total cost of fees'),
    balance: money('Balance after fees'),
    free: money('Balance with no fees'),
    share: f.optional(pct('Share of gains lost to fees', 1)),
    paid: money('Fees paid directly'),
    alternative: money('Balance with the alternative fee'),
    difference: money('Advantage of the alternative'),
    path: f.table({
      label: 'Yearly balances',
      columns: {
        year: f.integer({ label: 'Year' }),
        none: money('No fees'),
        mine: money('Your fee'),
        alt: money('Alternative'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'year',
    y: ['none', 'mine', 'alt'],
    title: 'Growth with and without fees',
  },
  compute: ({ start, yearly, gross, fee, other, years }) => {
    check(start + yearly > 0, 'Enter a starting balance or a yearly contribution.', 'start');
    const g = gross / 100;
    let none = start;
    let mine = start;
    let alt = start;
    let paid = 0;
    const path = [{ year: 0, none, mine, alt }];
    for (let year = 1; year <= years; year++) {
      paid += (mine * fee) / 100;
      none = none * (1 + g) + yearly;
      mine = mine * (1 + g - fee / 100) + yearly;
      alt = alt * (1 + g - other / 100) + yearly;
      path.push({ year, none, mine, alt });
    }
    const gains = none - start - yearly * years;
    return {
      cost: none - mine,
      balance: mine,
      free: none,
      share: gains > 0 ? ((none - mine) / gains) * 100 : null,
      paid,
      alternative: alt,
      difference: alt - mine,
      path,
    };
  },
  examples: [
    {
      title: 'Retirement account over 30 years',
      inputs: { start: 50000, yearly: 6000, gross: 7, fee: 1, other: 0.05, years: 30 },
      outputs: {
        cost: 185853.7941,
        balance: 761523.6759,
        free: 947377.4701,
        share: 25.90739212,
        paid: 88587.27932,
        alternative: 937004.6614,
        difference: 175480.9854,
      },
    },
    {
      title: 'Lump sum for 20 years',
      inputs: { start: 100000, gross: 4, fee: 0.5, other: 0.25, years: 20, yearly: 0 },
      outputs: {
        cost: 20133.42796,
        balance: 198978.8863,
        free: 219112.3143,
        share: 16.90289377,
        paid: 14139.84091,
        alternative: 208815.1996,
        difference: 9836.313267,
      },
    },
    {
      title: 'Flat market',
      inputs: { start: 1000, gross: 0, fee: 1, other: 0, years: 2, yearly: 0 },
      outputs: { balance: 980.1, paid: 19.9, share: null },
    },
  ],
});
