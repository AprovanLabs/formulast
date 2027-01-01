import { check, defineFormula, f, solve } from 'formulast';
import {
  amount,
  clean,
  dollars,
  extra,
  money,
  payment,
  pct,
  rate,
  remaining,
} from '../_shared/money';

/** Everything paid to own the item outright after `keep` months: payments plus any payoff. */
function costOver(loan: number, r: number, n: number, keep: number) {
  const pay = payment(loan, r, n);
  const k = Math.min(keep, n);
  const payoff = k < n ? remaining(loan, r, pay, k) : 0;
  return { pay, payoff, cost: pay * k + payoff };
}

export default defineFormula({
  title: 'Rebate vs low-rate financing',
  summary:
    'Compares taking a cash rebate with a regular loan against giving it up for discounted financing.',
  about:
    'Car makers and other sellers often make you choose between cash back and a promotional interest rate. Taking the rebate shrinks the loan but leaves you borrowing at an ordinary rate. This adds up what each choice costs over the time you expect to keep the loan. If you sell or pay off early, the balance still owed then counts as a cost, which tends to favor the rebate. The break-even rate is the highest ordinary rate at which the rebate still wins. The down payment applies to both choices. Sales tax is left out, and payments are compared without discounting for timing.',
  tags: [
    'cash rebate',
    '0% financing',
    'cash back or low apr',
    'dealer incentive',
    'car loan',
    'auto loan',
    'promotional financing',
    'rebate or low interest',
  ],
  equation:
    'cost = payments made × k + balance owed after k months\nk = months kept, up to the term\nlow-rate loan = price − down payment; rebate loan = that − rebate',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, Auto loan key terms: manufacturer incentives',
      url: 'https://www.consumerfinance.gov/consumer-tools/auto-loans/answers/key-terms/',
    },
  ],
  caution: 'An estimate for planning. Promotional rates often require top-tier credit.',
  inputs: {
    price: amount('Price', { max: 1e9 }),
    down: extra('Down payment', { max: 1e9 }),
    rebate: amount('Cash rebate', { max: 1e9 }),
    lowRate: rate('Promotional rate', { max: 50, default: 0 }),
    lowMonths: f.integer({ label: 'Promotional term', unit: 'months', min: 1, max: 120 }),
    marketRate: rate('Rate with the rebate', {
      max: 50,
      help: 'The rate you would get from a bank or credit union.',
    }),
    marketMonths: f.integer({ label: 'Term with the rebate', unit: 'months', min: 1, max: 120 }),
    keep: f.optional(
      f.integer({
        label: 'Months you keep the loan',
        unit: 'months',
        min: 1,
        max: 120,
        help: 'Leave blank to keep each loan for its full term.',
      }),
    ),
  },
  outputs: {
    verdict: f.text({ label: 'Cheaper choice' }),
    difference: money('Difference in cost'),
    breakEven: f.optional(
      pct('Break-even rate with the rebate', 2, 'Below this rate, the rebate costs less.'),
    ),
    comparison: f.table({
      label: 'Side by side',
      columns: {
        item: f.text({ label: 'Item' }),
        low: money('Low rate'),
        cash: money('Rebate'),
      },
    }),
  },
  compute: (i) => {
    const base = i.price - i.down;
    check(base > 0, 'The down payment must be less than the price.', 'down');
    const reduced = base - i.rebate;
    check(reduced > 0, 'The rebate and down payment already cover the price.', 'rebate');
    const keep = i.keep ?? 120;
    const low = costOver(base, i.lowRate / 1200, i.lowMonths, keep);
    const cash = costOver(reduced, i.marketRate / 1200, i.marketMonths, keep);
    const gap = clean(cash.cost - low.cost, base);
    const even =
      reduced > low.cost
        ? null
        : solve((r) => costOver(reduced, r, i.marketMonths, keep).cost - low.cost, 0, 1);
    return {
      verdict:
        Math.abs(gap) < 0.005
          ? 'Both cost the same'
          : gap > 0
            ? `Low rate, by ${dollars(gap)}`
            : `Rebate, by ${dollars(-gap)}`,
      difference: Math.abs(gap) < 0.005 ? 0 : Math.abs(gap),
      breakEven: even === null ? null : even * 1200,
      comparison: [
        { item: 'Amount borrowed', low: base, cash: reduced },
        { item: 'Monthly payment', low: low.pay, cash: cash.pay },
        { item: 'Balance paid off early', low: low.payoff, cash: cash.payoff },
        {
          item: 'Interest',
          low: Math.max(0, clean(low.cost - base, base)),
          cash: Math.max(0, clean(cash.cost - reduced, base)),
        },
        { item: 'Total cost', low: low.cost, cash: cash.cost },
      ],
    };
  },
  examples: [
    {
      title: '$3,000 back or 1.9% for 5 years',
      inputs: {
        price: 35000,
        down: 3000,
        rebate: 3000,
        lowRate: 1.9,
        lowMonths: 60,
        marketRate: 6.5,
        marketMonths: 60,
      },
      outputs: {
        difference: 475.727,
        breakEven: 5.9138,
        comparison: [
          { low: 32000, cash: 29000 },
          { low: 559.49, cash: 567.418 },
          { low: 0, cash: 0 },
          {},
          { low: 33569.371, cash: 34045.098 },
        ],
      },
      tolerance: 0.005,
    },
    {
      title: 'Selling after 3 years',
      inputs: {
        price: 40000,
        rebate: 4000,
        lowRate: 0,
        lowMonths: 72,
        marketRate: 7,
        marketMonths: 60,
        keep: 36,
      },
      outputs: { difference: 1583.776, breakEven: 5.0708 },
      tolerance: 0.005,
    },
    {
      title: 'Rebate wins outright',
      inputs: {
        price: 12000,
        rebate: 1200,
        lowRate: 0,
        lowMonths: 12,
        marketRate: 0,
        marketMonths: 12,
      },
      outputs: { difference: 1200 },
    },
  ],
  refusals: [
    {
      inputs: {
        price: 10000,
        down: 10000,
        rebate: 500,
        lowMonths: 60,
        marketRate: 6,
        marketMonths: 60,
      },
      message: 'less than the price',
    },
  ],
});
