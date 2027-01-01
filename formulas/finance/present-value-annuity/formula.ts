import { defineFormula, f } from 'formulast';
import { annuity, extra, growth, MAX, money, rate, sinking } from '../_shared/money';

const PER = { annually: 1, semiannually: 2, quarterly: 4, monthly: 12 };

export default defineFormula({
  title: 'Present value of an annuity',
  summary: 'Discounts a series of equal payments, and any final lump sum, to its present value.',
  about:
    'Money received later is worth less than money in hand, because cash today can earn a return. The present value of an annuity is the lump sum that equals a run of fixed payments at your chosen discount rate. Use it to weigh a pension or settlement against a lump sum, or to value a lease. Payments that arrive at the start of each period are worth slightly more. The result assumes every payment arrives in full.',
  tags: [
    'present value',
    'annuity',
    'pv',
    'time value of money',
    'discounting',
    'lump sum',
    'annuity due',
    'pension',
    'what is a stream of payments',
    'worth today',
  ],
  equation:
    'PV = PMT × (1 − (1 + r)^−n) ÷ r + FV × (1 + r)^−n\npaid at the start: multiply the PMT term by (1 + r)\nr = annual rate ÷ periods per year',
  sources: [
    {
      title: 'Microsoft, PV function',
      url: 'https://support.microsoft.com/en-us/excel/functions/pv-function',
    },
  ],
  inputs: {
    rate: rate('Annual discount rate'),
    years: f.integer({ label: 'Length', unit: 'years', min: 1, max: 100 }),
    frequency: f.choice({
      label: 'Payments made',
      default: 'monthly',
      options: {
        annually: 'Annually',
        semiannually: 'Twice a year',
        quarterly: 'Quarterly',
        monthly: 'Monthly',
      },
    }),
    payment: f.money({
      label: 'Payment each period',
      min: 0,
      max: MAX,
      follows: {
        frequency: {
          annually: { label: 'Yearly payment' },
          semiannually: { label: 'Payment every six months' },
          quarterly: { label: 'Quarterly payment' },
          monthly: { label: 'Monthly payment' },
        },
      },
    }),
    timing: f.choice({
      label: 'Timing',
      default: 'end',
      options: { end: 'End of each period', start: 'Start of each period' },
    }),
    lump: extra('Final lump sum', {
      advanced: true,
      help: 'An extra amount received at the very end.',
    }),
  },
  outputs: {
    present: money('Present value'),
    total: money('Total of all payments'),
    discount: money('Discount for waiting'),
    future: money('Value at the end if reinvested'),
    count: f.integer({ label: 'Number of payments' }),
    path: f.table({
      label: 'Value by length',
      columns: {
        year: f.integer({ label: 'Years of payments' }),
        value: money('Present value'),
        paid: money('Undiscounted total'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'year',
    y: ['value', 'paid'],
    title: 'Present value of payments alone',
  },
  compute: ({ payment, rate, years, frequency, timing, lump }) => {
    const k = PER[frequency];
    const r = rate / 100 / k;
    const n = years * k;
    const due = timing === 'start' ? 1 + r : 1;
    const present = payment * annuity(r, n) * due + lump * (1 + growth(r, -n));
    const total = payment * n + lump;
    const path = [];
    for (let year = 0; year <= years; year++)
      path.push({ year, value: payment * annuity(r, year * k) * due, paid: payment * year * k });
    return {
      present,
      total,
      discount: Math.max(0, total - present),
      future: payment * sinking(r, n) * due + lump,
      count: n,
      path,
    };
  },
  examples: [
    {
      title: 'Published example: $500 a month for 20 years',
      inputs: { payment: 500, rate: 8, years: 20 },
      outputs: { present: 59777.15, total: 120000, count: 240 },
      tolerance: 0.01,
    },
    {
      title: 'Published example: $1,000 a month at 12%',
      inputs: { payment: 1000, rate: 12, years: 1 },
      outputs: { future: 12682.5 },
      tolerance: 0.01,
    },
    {
      title: 'Yearly payments in advance',
      inputs: {
        payment: 10000,
        rate: 5,
        years: 10,
        frequency: 'annually',
        timing: 'start',
        lump: 50000,
      },
      outputs: { present: 111773.8794, future: 182067.8716, total: 150000 },
      tolerance: 0.001,
    },
    {
      title: 'No discounting',
      inputs: { payment: 100, rate: 0, years: 2, frequency: 'quarterly' },
      outputs: { present: 800, discount: 0 },
    },
    {
      title: 'Twice a year at 10%',
      inputs: { payment: 1050, rate: 10, years: 1, frequency: 'semiannually' },
      outputs: { present: 1952.381, count: 2 },
      tolerance: 0.001,
    },
  ],
});
