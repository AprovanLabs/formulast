import { defineFormula, f, sum } from 'formulast';
import { amount, extra, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Debt-to-income ratio',
  summary:
    'Measures monthly debt payments against gross income and shows the room left under a lender’s limit.',
  about:
    'Lenders divide your required monthly debt payments by your income before tax to judge whether you can take on more. The back-end ratio counts every debt. The front-end ratio counts housing alone, including mortgage principal and interest, property tax, insurance, and association dues. List minimum payments on cards and loans, plus obligations such as child support. Leave out groceries, utilities, and other living costs. Limits vary by lender and loan program, so set the one that applies to you.',
  tags: [
    'dti',
    'debt to income',
    'front-end ratio',
    'back-end ratio',
    'borrowing capacity',
    'mortgage qualification',
    'debt',
    'what is my dti',
  ],
  equation:
    'back-end DTI = (housing + other debts) ÷ gross monthly income\nfront-end DTI = housing ÷ gross monthly income\nroom = limit × gross monthly income − total payments',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, What is a debt-to-income ratio?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/',
    },
    {
      title: 'Fannie Mae Selling Guide B3-6-02, Debt-to-Income Ratios',
      url: 'https://selling-guide.fanniemae.com/sel/b3-6-02/debt-income-ratios',
    },
  ],
  caution: 'An estimate for planning. Each lender decides which income and debts count.',
  inputs: {
    income: amount('Gross income', { help: 'Before taxes and deductions.' }),
    per: f.choice({
      label: 'Income is',
      default: 'monthly',
      options: { monthly: 'Per month', yearly: 'Per year' },
    }),
    housing: extra('Monthly housing payment', {
      help: 'Mortgage or rent, with property tax, insurance, and dues.',
    }),
    debts: f.table({
      label: 'Other monthly debts',
      default: [],
      max: 30,
      columns: {
        name: f.text({ label: 'Debt', maxLength: 40, default: '' }),
        payment: f.money({ label: 'Monthly payment', min: 0, max: 1e9 }),
      },
    }),
    limit: rate('Lender’s limit', {
      min: 1,
      step: 1,
      default: 36,
      help: 'Fannie Mae uses 36% as the base limit for manually underwritten loans and up to 50% for automated ones.',
    }),
  },
  outputs: {
    backEnd: pct('Debt-to-income ratio', 1),
    frontEnd: pct('Front-end ratio (housing only)', 1),
    status: f.text({ label: 'Against the limit' }),
    room: f.optional(money('Room for more monthly payments')),
    over: f.optional(money('Monthly payments over the limit')),
    total: money('Total monthly debt payments'),
    allowed: money('Most allowed under the limit'),
    monthlyIncome: money('Gross monthly income'),
    needed: money('Monthly income needed to meet the limit'),
    breakdown: f.table({
      label: 'Share of income by debt',
      columns: {
        item: f.text({ label: 'Debt' }),
        amount: money('Monthly'),
        share: pct('Share of income', 1),
      },
    }),
  },
  compute: ({ income, per, housing, debts, limit }) => {
    const gross = per === 'yearly' ? income / 12 : income;
    const total = housing + sum(debts.map((d) => d.payment));
    const share = (v: number) => (v / gross) * 100;
    const allowed = (gross * limit) / 100;
    const gap = allowed - total;
    const within = gap >= -1e-9 * gross;
    const rows = [
      ...(housing > 0 ? [{ item: 'Housing', amount: housing, share: share(housing) }] : []),
      ...debts.map((d, i) => ({
        item: d.name.trim() || `Debt ${i + 1}`,
        amount: d.payment,
        share: share(d.payment),
      })),
    ];
    return {
      backEnd: share(total),
      frontEnd: share(housing),
      status: within ? `Within the ${limit}% limit` : `Above the ${limit}% limit`,
      room: within ? Math.max(0, gap) : null,
      over: within ? null : -gap,
      total,
      allowed,
      monthlyIncome: gross,
      needed: total / (limit / 100),
      breakdown: rows,
    };
  },
  examples: [
    {
      title: 'CFPB example: $2,000 of $6,000',
      inputs: {
        income: 6000,
        housing: 1500,
        debts: [
          { name: 'Auto loan', payment: 100 },
          { name: 'Other debts', payment: 400 },
        ],
      },
      outputs: {
        backEnd: 33.3333,
        frontEnd: 25,
        total: 2000,
        allowed: 2160,
        room: 160,
        over: null,
        status: 'Within the 36% limit',
      },
      tolerance: 0.001,
    },
    {
      title: 'Yearly income, over the limit',
      inputs: {
        income: 60000,
        per: 'yearly',
        housing: 1800,
        debts: [{ name: 'Student loan', payment: 450 }],
        limit: 40,
      },
      outputs: { backEnd: 45, frontEnd: 36, over: 250, room: null, needed: 5625 },
    },
    {
      title: 'No debts',
      inputs: { income: 4000 },
      outputs: { backEnd: 0, room: 1440, breakdown: [] },
    },
  ],
});
