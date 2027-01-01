import { check, defineFormula, f, plural } from 'formulast';
import {
  amount,
  clean,
  extra,
  impliedRate,
  money,
  payment,
  pct,
  REG_Z,
  rate,
} from '../_shared/money';

const EVERY = { biweekly: 26, weekly: 52, monthly: 12 };

export default defineFormula({
  title: 'Buy now, pay later cost',
  summary:
    'Turns the fees and interest on an installment plan into a dollar cost and an equivalent APR.',
  about:
    'Many pay-in-four plans charge nothing when every installment is on time, but a flat fee, a late fee, or a forfeited cash discount on a short plan can equal a very high annual rate. The equivalent APR is the rate at which the installments repay the cash price you would otherwise have paid, using the actuarial method. Fees are spread evenly across the installments. An APR on a plan lasting a few weeks exaggerates how the cost feels, so look at the dollar cost too.',
  tags: [
    'buy now pay later',
    'bnpl',
    'pay in 4',
    'installments',
    'apr',
    'point of sale loan',
    'financing',
    'what does bnpl really cost',
  ],
  equation:
    'cost = interest + fees + forfeited discount\ncash price − upfront payment = installment × Σ (1 + i)^−k\nequivalent APR = i × installments per year',
  sources: [
    REG_Z,
    {
      title: 'Consumer Financial Protection Bureau, What is a Buy Now, Pay Later (BNPL) loan?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-buy-now-pay-later-bnpl-loan-en-2119/',
    },
  ],
  caution: 'An estimate for comparison. Short plans are often exempt from APR disclosure rules.',
  inputs: {
    price: amount('Purchase price', { max: 1e7 }),
    count: f.integer({ label: 'Number of installments', min: 2, max: 120, default: 4 }),
    every: f.choice({
      label: 'Installments due',
      default: 'biweekly',
      options: { biweekly: 'Every 2 weeks', weekly: 'Weekly', monthly: 'Monthly' },
    }),
    upfront: f.boolean({ label: 'First installment due at checkout', default: true }),
    apr: rate('Stated interest rate', { default: 0, help: 'Leave at 0 for interest-free plans.' }),
    fees: extra('Fees', {
      max: 1e7,
      help: 'All plan and expected late fees over the life of the plan.',
    }),
    discount: rate('Discount lost by not paying cash', { max: 50, default: 0, advanced: true }),
  },
  outputs: {
    cost: money('Extra cost over paying cash'),
    effectiveApr: pct('Equivalent APR', 1),
    installment: money('Each installment'),
    total: money('Total paid'),
    interest: money('Interest'),
    share: pct('Extra cost as a share of the price'),
    length: f.text({ label: 'Last installment' }),
  },
  compute: ({ price, count, every, upfront, apr, fees, discount }) => {
    const perYear = EVERY[every];
    const r = apr / 100 / perYear;
    // With a payment at checkout, only the remainder is financed.
    const base = upfront ? payment(price, r, count) / (1 + r) : payment(price, r, count);
    const installment = base + fees / count;
    const total = installment * count;
    const cash = price * (1 - discount / 100);
    const cost = Math.max(0, clean(total - cash, price));
    const financed = upfront ? cash - installment : cash;
    check(
      financed > 0,
      'The first installment exceeds the cash price. Check the fees and discount.',
      'fees',
    );
    const i = cost === 0 ? 0 : impliedRate(financed, installment, upfront ? count - 1 : count);
    check(i !== null, 'These fees are too large to express as a rate.', 'fees');
    const span = upfront ? count - 1 : count;
    return {
      cost,
      effectiveApr: i * perYear * 100,
      installment,
      total,
      interest: Math.max(0, clean(base * count - price, price)),
      share: (cost / price) * 100,
      length: `In ${every === 'monthly' ? plural(span, 'month') : plural(every === 'weekly' ? span : span * 2, 'week')}`,
    };
  },
  examples: [
    {
      title: 'Pay in four with one late fee',
      inputs: { price: 400, fees: 8 },
      outputs: {
        cost: 8,
        installment: 102,
        total: 408,
        effectiveApr: 34.7456,
        length: 'In 6 weeks',
      },
      tolerance: 0.001,
    },
    {
      title: 'Truly free',
      inputs: { price: 200 },
      outputs: { cost: 0, effectiveApr: 0, installment: 50 },
    },
    {
      title: 'Twelve monthly payments with interest',
      inputs: { price: 1200, count: 12, every: 'monthly', upfront: false, apr: 24 },
      outputs: { installment: 113.4715, cost: 161.6582, effectiveApr: 24 },
      tolerance: 0.001,
    },
    {
      title: 'Giving up a cash discount',
      inputs: { price: 1000, count: 10, every: 'monthly', upfront: false, discount: 5 },
      outputs: { cost: 50, effectiveApr: 11.3237 },
      tolerance: 0.001,
    },
  ],
});
