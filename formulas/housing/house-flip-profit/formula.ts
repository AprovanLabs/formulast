import { defineFormula, f } from 'formulast';
import { amount, clean, extra, MAX, money, pct, rate } from '../_shared/money';

const financed = { financed: true };

export default defineFormula({
  title: 'House flip profit',
  summary:
    'Estimates the profit and return on a house flip after purchase, rehab, holding, financing, and selling costs.',
  about:
    'A flip earns the resale price minus everything spent to buy, fix, carry, and sell the house. Return on cash divides that profit by the money you put in yourself, so borrowing raises it on a good deal and deepens the loss on a bad one. The loan is treated as interest-only on the full amount for the whole holding period, which overstates interest when rehab funds are drawn in stages. Add a contingency to pad the rehab budget for overruns; every step then uses the padded figure. The annualized return assumes you could repeat the same result all year. Profit is before income tax. The 70% rule offer is a rough screen that many investors adjust for their market.',
  tags: [
    'house flipping',
    'fix and flip',
    'flip profit',
    'after repair value',
    'arv',
    '70% rule',
    'hard money loan',
    'real estate investing',
    'rehab',
    'how much profit on a flip',
  ],
  equation:
    'rehab = rehab budget × (1 + contingency)\nloan = price × share financed + rehab × share financed\nfinancing = loan × (points + rate × months ÷ 12) + lender fees\nprofit = resale × (1 − selling costs) − price − buying costs − rehab − holding − financing\nreturn on cash = profit ÷ (costs before sale − loan)\nannualized = (1 + return)^(12 ÷ months) − 1\n70% rule offer = 0.7 × resale − rehab',
  sources: [
    {
      title: 'BiggerPockets, The Costs of Flipping a House',
      url: 'https://www.biggerpockets.com/blog/cost-to-flip-a-house',
    },
  ],
  caution:
    'An estimate for screening, not investment or tax advice. Rehab overruns, delays, and a lower resale price can turn a profit into a loss.',
  inputs: {
    price: amount('Purchase price'),
    resale: amount('Resale price after repairs', {
      help: 'Also called the after-repair value, or ARV.',
    }),
    rehab: f.money({ label: 'Rehab budget', min: 0, max: MAX }),
    contingency: rate('Rehab contingency', {
      default: 0,
      step: 5,
      help: 'Cushion added to the rehab budget for overruns. Leave at 0 if the budget already includes one.',
    }),
    months: f.integer({
      label: 'Months held',
      unit: 'months',
      min: 1,
      max: 60,
      default: 6,
      help: 'From purchase to the closing of the resale.',
    }),
    holding: extra('Holding costs per month', {
      default: 600,
      help: 'Property tax, insurance, utilities, and dues. Leave out loan interest.',
    }),
    buyCosts: rate('Buying costs', {
      max: 20,
      default: 2,
      help: 'Closing costs as a share of the purchase price.',
    }),
    sellCosts: rate('Selling costs', {
      max: 30,
      default: 7,
      help: 'Commission and closing costs as a share of the resale price.',
    }),
    financed: f.boolean({ label: 'Use a loan', default: false }),
    loanShare: f.percent({
      label: 'Share of price financed',
      min: 0,
      max: 100,
      step: 5,
      default: 85,
      when: financed,
    }),
    rehabShare: f.percent({
      label: 'Share of rehab financed',
      min: 0,
      max: 100,
      step: 5,
      default: 100,
      when: financed,
    }),
    rate: f.percent({
      label: 'Loan interest rate',
      min: 0,
      max: 40,
      step: 0.25,
      default: 11,
      when: financed,
    }),
    points: f.percent({
      label: 'Loan points',
      min: 0,
      max: 15,
      step: 0.25,
      default: 2,
      when: financed,
      help: 'Upfront fee as a share of the loan.',
    }),
    lenderFees: f.money({
      label: 'Other lender fees',
      min: 0,
      max: MAX,
      default: 1500,
      when: financed,
    }),
  },
  outputs: {
    profit: money('Profit'),
    roi: f.optional(pct('Return on cash invested', 1)),
    annualized: f.optional(pct('Annualized return on cash', 1)),
    margin: pct('Profit as a share of resale', 1),
    cash: money('Cash you invest'),
    total: money('Total cost'),
    loan: f.optional(money('Loan amount')),
    breakEven: money('Break-even resale price'),
    maxOffer: f.optional(money('Maximum offer by the 70% rule')),
    costs: f.table({
      label: 'Costs',
      columns: {
        item: f.text({ label: 'Item' }),
        cost: money('Amount'),
      },
    }),
  },
  compute: (i) => {
    const buy = (i.price * i.buyCosts) / 100;
    const rehab = i.rehab * (1 + i.contingency / 100);
    const hold = i.holding * i.months;
    const loan = i.financed ? (i.price * i.loanShare + rehab * i.rehabShare) / 100 : 0;
    const interest = ((loan * i.rate) / 1200) * i.months;
    const fees = i.financed ? (loan * i.points) / 100 + i.lenderFees : 0;
    const before = i.price + buy + rehab + hold + interest + fees;
    const sell = (i.resale * i.sellCosts) / 100;
    const profit = clean(i.resale - sell - before, i.resale);
    const cash = Math.max(0, clean(before - loan, before));
    const roi = cash >= 0.01 ? profit / cash : null;
    const yearly = roi !== null && roi > -1 ? (1 + roi) ** (12 / i.months) - 1 : null;
    const offer = 0.7 * i.resale - rehab;
    const rows: [string, number][] = [
      ['Purchase price', i.price],
      ['Buying costs', buy],
      [i.contingency > 0 ? 'Rehab with contingency' : 'Rehab', rehab],
      ['Holding costs', hold],
      ['Loan interest', interest],
      ['Points and lender fees', fees],
      ['Selling costs', sell],
    ];
    return {
      profit,
      roi: roi === null ? null : roi * 100,
      annualized: yearly !== null && Number.isFinite(yearly * 100) ? yearly * 100 : null,
      margin: (profit / i.resale) * 100,
      cash,
      total: before + sell,
      loan: i.financed ? loan : null,
      breakEven: before / (1 - i.sellCosts / 100),
      maxOffer: offer > 0 ? offer : null,
      costs: rows.filter(([, c]) => c > 0).map(([item, cost]) => ({ item, cost })),
    };
  },
  examples: [
    {
      title: 'Six-month flip with a hard money loan',
      inputs: { price: 190000, resale: 330000, rehab: 50000, contingency: 10, financed: true },
      outputs: {
        profit: 36762.5,
        roi: 68.5388,
        annualized: 184.0533,
        margin: 11.1402,
        cash: 53637.5,
        total: 293237.5,
        loan: 216500,
        breakEven: 290470.4301,
        maxOffer: 176000,
      },
      tolerance: 0.001,
    },
    {
      title: 'Cash purchase at the 70% rule price',
      inputs: {
        price: 128000,
        resale: 260000,
        rehab: 54000,
        months: 5,
        holding: 500,
      },
      outputs: {
        profit: 54740,
        roi: 29.2633,
        annualized: 85.1573,
        margin: 21.0538,
        cash: 187060,
        total: 205260,
        loan: null,
        breakEven: 201139.7849,
        maxOffer: 128000,
      },
      tolerance: 0.001,
    },
    {
      title: 'Slow flip that loses money',
      inputs: {
        price: 250000,
        resale: 330000,
        rehab: 45000,
        contingency: 10,
        months: 10,
        financed: true,
        loanShare: 80,
        rehabShare: 0,
        rate: 10,
        points: 1.5,
      },
      outputs: {
        profit: -24766.6667,
        roi: -18.8101,
        annualized: -22.1243,
        cash: 131666.6667,
        total: 354766.6667,
        loan: 200000,
        breakEven: 356630.8244,
      },
      tolerance: 0.001,
    },
  ],
});
