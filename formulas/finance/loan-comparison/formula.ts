import { check, defineFormula, f } from 'formulast';
import {
  amount,
  clean,
  dollars,
  extra,
  impliedRate,
  money,
  payment,
  pct,
  REG_Z,
  rate,
} from '../_shared/money';

export default defineFormula({
  title: 'Loan comparison',
  summary: 'Compares two loan offers on payment, total cost, and the APR once fees are included.',
  about:
    'A lower rate can hide higher fees. Both offers here finance the same amount, and upfront fees are treated as paid out of the proceeds, so you receive less than you borrow. The APR with fees is the rate that equates the cash you actually receive with the payments you make, following the actuarial method used for US loan disclosures. When terms differ, the cheaper total and the lower APR can point to different loans.',
  tags: [
    'loan comparison',
    'compare loans',
    'apr',
    'origination fee',
    'loan',
    'fees',
    'interest',
    'refinance',
    'which of these two loans',
    'which loan costs less',
  ],
  equation:
    'cost = interest + fees = payment × n − (amount − fees)\nAPR with fees: amount − fees = payment × (1 − (1 + i)^−n) ÷ i, APR = 12 × i',
  sources: [REG_Z],
  caution: 'An estimate for planning. Your lender’s disclosures govern.',
  inputs: {
    amount: amount('Loan amount'),
    rateA: rate('Loan A interest rate'),
    monthsA: f.integer({ label: 'Loan A term', unit: 'months', min: 1, max: 600 }),
    feesA: extra('Loan A fees'),
    rateB: rate('Loan B interest rate'),
    monthsB: f.integer({ label: 'Loan B term', unit: 'months', min: 1, max: 600 }),
    feesB: extra('Loan B fees'),
  },
  outputs: {
    verdict: f.text({ label: 'Lower total cost' }),
    difference: money('Difference in total cost'),
    aprA: pct('Loan A APR with fees', 3),
    aprB: pct('Loan B APR with fees', 3),
    paymentA: money('Loan A monthly payment'),
    paymentB: money('Loan B monthly payment'),
    comparison: f.table({
      label: 'Side by side',
      columns: { item: f.text({ label: 'Item' }), a: money('Loan A'), b: money('Loan B') },
    }),
  },
  compute: (i) => {
    const offer = (r: number, n: number, fees: number, field: string) => {
      check(fees < i.amount, 'Fees must be less than the loan amount.', field);
      const pay = payment(i.amount, r / 1200, n);
      const total = pay * n;
      const implied = fees === 0 ? r / 1200 : impliedRate(i.amount - fees, pay, n);
      check(implied !== null, 'These fees are too large for this term.', field);
      return {
        pay,
        total,
        interest: Math.max(0, clean(total - i.amount, i.amount)),
        fees,
        cost: Math.max(0, clean(total - i.amount + fees, i.amount)),
        apr: implied * 1200,
      };
    };
    const a = offer(i.rateA, i.monthsA, i.feesA, 'feesA');
    const b = offer(i.rateB, i.monthsB, i.feesB, 'feesB');
    const difference = Math.abs(a.cost - b.cost);
    return {
      verdict:
        difference < 0.005
          ? 'Both cost the same'
          : `Loan ${a.cost < b.cost ? 'A' : 'B'} saves ${dollars(difference)}`,
      difference,
      aprA: a.apr,
      aprB: b.apr,
      paymentA: a.pay,
      paymentB: b.pay,
      comparison: [
        { item: 'Cash received', a: i.amount - a.fees, b: i.amount - b.fees },
        { item: 'Monthly payment', a: a.pay, b: b.pay },
        { item: 'Total interest', a: a.interest, b: b.interest },
        { item: 'Fees', a: a.fees, b: b.fees },
        { item: 'Total cost of borrowing', a: a.cost, b: b.cost },
        { item: 'Total of payments', a: a.total, b: b.total },
      ],
    };
  },
  examples: [
    {
      title: 'Lower rate with a fee',
      inputs: { amount: 20000, rateA: 8, monthsA: 60, rateB: 7, monthsB: 60, feesB: 800 },
      outputs: {
        paymentA: 405.5279,
        paymentB: 396.024,
        aprA: 8,
        aprB: 8.7273,
        difference: 229.7651,
      },
      tolerance: 0.001,
    },
    {
      title: 'Published example: $10,000 for 10 months',
      inputs: { amount: 10000, rateA: 8, monthsA: 10, rateB: 0, monthsB: 10 },
      outputs: { paymentA: 1037.03, paymentB: 1000, difference: 370.32 },
      tolerance: 0.01,
    },
    {
      title: 'Identical offers',
      inputs: { amount: 5000, rateA: 6, monthsA: 24, rateB: 6, monthsB: 24 },
      outputs: { verdict: 'Both cost the same', difference: 0 },
    },
  ],
  refusals: [
    {
      inputs: { amount: 1000, rateA: 5, monthsA: 12, feesA: 1000, rateB: 5, monthsB: 12 },
      message: 'less than the loan',
    },
  ],
});
