import { defineFormula, f } from 'formulast';
import { amount, extra, INVEST, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Cap rate',
  summary:
    'Calculates a rental property’s capitalization rate from its income, expenses, and price.',
  about:
    'The capitalization rate is one year of net operating income divided by the property’s value. It measures the unleveraged yield, so mortgage payments, depreciation, and income tax stay out of it. Investors use it to compare similar buildings in one market. A higher cap rate often signals higher risk or slower growth. Enter a target rate to see the price that would deliver it.',
  tags: [
    'cap rate',
    'capitalization rate',
    'noi',
    'net operating income',
    'rental property',
    'real estate investing',
    'rental yield',
    'cap rate on this property',
  ],
  equation:
    'NOI = gross income × (1 − vacancy) − operating expenses\ncap rate = NOI ÷ price\nprice at target = NOI ÷ target cap rate',
  caution: INVEST,
  inputs: {
    price: amount('Price or value'),
    income: f.money({ label: 'Gross rental income per year', min: 0, max: 1e10 }),
    expenses: extra('Operating expenses per year', {
      help: 'Taxes, insurance, repairs, and management. Leave out mortgage payments.',
    }),
    vacancy: rate('Vacancy allowance', { default: 5, step: 1 }),
    target: rate('Target cap rate', { min: 0.5, max: 50, default: 6 }),
  },
  outputs: {
    capRate: pct('Cap rate'),
    noi: money('Net operating income'),
    effective: money('Income after vacancy'),
    expenseRatio: f.optional(pct('Operating expense ratio', 1)),
    targetPrice: money('Price that meets your target'),
    payback: f.optional(
      f.number({ label: 'Years of income to equal the price', unit: 'years', decimals: 1 }),
    ),
  },
  compute: ({ price, income, expenses, vacancy, target }) => {
    const effective = income * (1 - vacancy / 100);
    const noi = effective - expenses;
    return {
      capRate: (noi / price) * 100,
      noi,
      effective,
      expenseRatio: effective >= 0.01 ? (expenses / effective) * 100 : null,
      targetPrice: Math.max(0, (noi * 100) / target),
      payback: noi >= 0.01 ? price / noi : null,
    };
  },
  examples: [
    {
      title: 'Small apartment building',
      inputs: { price: 1200000, income: 132000, expenses: 48000, vacancy: 5, target: 7 },
      outputs: { effective: 125400, noi: 77400, capRate: 6.45, targetPrice: 1105714.2857 },
      tolerance: 0.001,
    },
    {
      title: 'Fully let',
      inputs: { price: 500000, income: 50000, expenses: 10000, vacancy: 0, target: 8 },
      outputs: { capRate: 8, expenseRatio: 20, targetPrice: 500000, payback: 12.5 },
    },
    {
      title: 'Operating at a loss',
      inputs: { price: 200000, income: 10000, expenses: 14000, vacancy: 0 },
      outputs: { capRate: -2, targetPrice: 0, payback: null },
    },
  ],
});
