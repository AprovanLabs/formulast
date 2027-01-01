import { defineFormula, f } from 'formulast';
import { amount, extra, LENDER, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Loan-to-value ratio',
  summary: 'Calculates loan-to-value, combined loan-to-value, and your equity in a property.',
  about:
    'Loan-to-value compares the mortgage with what the property is worth. Lenders use it to price loans and decide on mortgage insurance, which conventional US loans usually require above 80%. For a purchase, lenders generally use the lower of the price and the appraisal. Combined LTV adds second mortgages and drawn home equity lines.',
  tags: [
    'loan to value',
    'ltv',
    'cltv',
    'home equity',
    'heloc',
    'mortgage',
    'pmi',
    'equity',
    'what is my loan to value ratio',
  ],
  equation:
    'LTV = first mortgage ÷ value\nCLTV = (first mortgage + other liens) ÷ value\nequity = value − all liens',
  sources: [
    {
      title:
        'Consumer Financial Protection Bureau, What is a loan-to-value ratio and how does it relate to my costs?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-loan-to-value-ratio-and-how-does-it-relate-to-my-costs-en-121/',
    },
  ],
  caution: LENDER,
  inputs: {
    value: amount('Appraised value'),
    loan: f.money({ label: 'First mortgage balance', min: 0, max: 1e10 }),
    other: extra('Second mortgage or HELOC balance'),
    price: f.optional(
      f.money({
        label: 'Purchase price',
        min: 1,
        max: 1e10,
        help: 'For a purchase. The lower of price and appraisal is used.',
      }),
    ),
    limit: rate('Target combined LTV', { min: 1, max: 150, step: 1, default: 80 }),
  },
  outputs: {
    ltv: pct('Loan-to-value', 2),
    cltv: pct('Combined loan-to-value', 2),
    equity: money('Equity'),
    equityShare: pct('Equity share', 2),
    used: money('Value used'),
    room: money('Room to borrow up to the target'),
    payDown: money('Pay down to reach the target'),
  },
  compute: ({ value, loan, other, price, limit }) => {
    const used = price === null ? value : Math.min(value, price);
    const all = loan + other;
    const cap = (used * limit) / 100;
    return {
      ltv: (loan / used) * 100,
      cltv: (all / used) * 100,
      equity: used - all,
      equityShare: ((used - all) / used) * 100,
      used,
      room: Math.max(0, cap - all),
      payDown: Math.max(0, all - cap),
    };
  },
  examples: [
    {
      title: 'Mortgage and a HELOC',
      inputs: { value: 500000, loan: 300000, other: 50000, limit: 85 },
      outputs: { ltv: 60, cltv: 70, equity: 150000, equityShare: 30, room: 75000, payDown: 0 },
    },
    {
      title: 'Low appraisal on a purchase',
      inputs: { value: 380000, price: 400000, loan: 342000 },
      outputs: { used: 380000, ltv: 90, payDown: 38000 },
    },
    {
      title: 'Underwater',
      inputs: { value: 200000, loan: 220000 },
      outputs: { ltv: 110, equity: -20000 },
    },
  ],
});
