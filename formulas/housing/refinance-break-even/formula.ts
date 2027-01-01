import { defineFormula, f } from 'formulast';
import {
  amount,
  clean,
  duration,
  LENDER,
  loanRate,
  money,
  payment,
  rate,
  remaining,
  term,
} from '../_shared/money';

export default defineFormula({
  title: 'How long until refinancing pays for itself?',
  summary: 'Finds how many months of lower payments it takes to recover the cost of refinancing.',
  about:
    'The simple break-even divides closing costs by the drop in your monthly payment. That can flatter a refinance that stretches the loan over more years, because part of the saving comes from repaying more slowly. The net benefit corrects for this: it adds up the payments saved, subtracts the costs, and accounts for the difference in what you still owe when you expect to move or refinance again.',
  tags: [
    'refinance',
    'refi',
    'break even',
    'mortgage',
    'closing costs',
    'interest rate',
    'mortgage refinance',
  ],
  equation:
    'break-even months = closing costs ÷ (monthly saving × (1 − tax rate))\nnet benefit = payments saved − costs − (new balance − old balance)',
  sources: [
    {
      title: 'Federal Reserve, A Consumer’s Guide to Mortgage Refinancings',
      url: 'https://www.federalreserve.gov/pubs/refinancings/',
    },
  ],
  caution: LENDER,
  inputs: {
    balance: amount('Current loan balance'),
    oldRate: loanRate('Current interest rate'),
    oldMonths: f.integer({ label: 'Time left on current loan', unit: 'months', min: 1, max: 480 }),
    newRate: loanRate('New interest rate'),
    newYears: term('New loan term'),
    costs: f.money({ label: 'Closing costs', min: 0, max: 1e9 }),
    stay: f.integer({
      label: 'Years you expect to keep the loan',
      unit: 'years',
      min: 1,
      max: 40,
      default: 7,
    }),
    rollIn: f.boolean({
      label: 'Add closing costs to the new loan',
      default: false,
      advanced: true,
    }),
    taxRate: rate('Tax rate if you deduct interest', {
      max: 60,
      step: 1,
      default: 0,
      advanced: true,
      help: 'Applies only to the simple break-even. Leave at 0 if you take the standard deduction.',
    }),
  },
  outputs: {
    breakEven: f.text({ label: 'Break-even' }),
    months: f.optional(f.number({ label: 'Months to break even', unit: 'months', decimals: 1 })),
    saving: money('Monthly saving'),
    oldPayment: money('Current payment'),
    newPayment: money('New payment'),
    benefit: money('Net benefit over your stay'),
    lifetime: money('Lifetime interest saved, after costs'),
    path: f.table({
      label: 'Net benefit by year',
      columns: { year: f.integer({ label: 'Year' }), net: money('Net benefit') },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'year',
    y: ['net'],
    title: 'Net benefit of refinancing',
  },
  compute: (i) => {
    const r0 = i.oldRate / 1200;
    const r1 = i.newRate / 1200;
    const n0 = i.oldMonths;
    const n1 = i.newYears * 12;
    const loan1 = i.balance + (i.rollIn ? i.costs : 0);
    const cash = i.rollIn ? 0 : i.costs;
    const p0 = payment(i.balance, r0, n0);
    const p1 = payment(loan1, r1, n1);
    const saving = clean(p0 - p1, i.balance);
    const after = saving * (1 - i.taxRate / 100);
    const months = i.costs === 0 && saving >= 0 ? 0 : after > 0 ? i.costs / after : null;
    const net = (k: number) =>
      clean(
        p0 * Math.min(k, n0) -
          p1 * Math.min(k, n1) -
          cash -
          (remaining(loan1, r1, n1, k) - remaining(i.balance, r0, n0, k)),
        i.balance,
      );
    const span = Math.ceil(Math.max(n0, n1) / 12);
    const path = [];
    for (let year = 0; year <= span; year++) path.push({ year, net: net(year * 12) });
    return {
      breakEven:
        months === null
          ? 'Never: the payment does not fall'
          : months === 0
            ? 'Immediately'
            : duration(Math.ceil(months - 1e-9)),
      months,
      saving,
      oldPayment: p0,
      newPayment: p1,
      benefit: net(i.stay * 12),
      lifetime: net(Math.max(n0, n1)),
      path,
    };
  },
  examples: [
    {
      title: 'Dropping from 7.25% to 6%',
      inputs: { balance: 320000, oldRate: 7.25, oldMonths: 324, newRate: 6, costs: 7000 },
      outputs: {
        oldPayment: 2253.4208,
        newPayment: 1918.5617,
        months: 20.9043,
        benefit: 19389.5773,
        lifetime: 32426.1313,
      },
      tolerance: 0.01,
    },
    {
      title: 'Federal Reserve worksheet example',
      inputs: { balance: 200000, oldRate: 6, oldMonths: 360, newRate: 5, costs: 2500, taxRate: 28 },
      outputs: { oldPayment: 1199.1, newPayment: 1073.64, saving: 125.46, months: 27.68 },
      tolerance: 0.01,
    },
    {
      title: 'Costs rolled in, no interest',
      inputs: {
        balance: 120000,
        oldRate: 0,
        oldMonths: 120,
        newRate: 0,
        newYears: 20,
        costs: 2400,
        rollIn: true,
        stay: 5,
      },
      outputs: { saving: 490, benefit: -2400, lifetime: -2400 },
    },
    {
      title: 'A higher rate never pays off',
      inputs: {
        balance: 100000,
        oldRate: 4,
        oldMonths: 240,
        newRate: 6,
        newYears: 20,
        costs: 3000,
      },
      outputs: { months: null, breakEven: 'Never: the payment does not fall' },
    },
  ],
});
