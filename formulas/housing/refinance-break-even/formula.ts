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
  title: 'Refinance break-even',
  summary:
    'Finds how long it takes for the interest saved by refinancing to cover the closing costs.',
  about:
    'Break-even is the first month in which the interest you have saved covers the closing costs. Counting interest rather than the drop in payment works whether the new term is shorter, the same, or longer: a shorter term often raises the payment while saving a great deal, and a longer one lowers the payment partly by repaying more slowly. The net benefit is the same measure at a chosen date. It adds up the payments saved, subtracts the costs, and accounts for the difference in what you still owe. A longer term can break even early and still cost more over the life of the loan, so check the lifetime figure too. The payments-only figure is the simpler rule of thumb that divides costs by the drop in payment.',
  tags: [
    'refinance',
    'refi',
    'break even',
    'mortgage',
    'closing costs',
    'interest rate',
    'mortgage refinance',
    'how long until refinancing',
    'pays for itself',
  ],
  equation:
    'net benefit = payments saved − costs − (new balance − old balance)\nbreak-even = first month when interest saved × (1 − tax rate) ≥ costs\npayments only = costs ÷ (monthly saving × (1 − tax rate))',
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
      help: 'Slows both break-even figures. Net benefit stays before tax. Leave at 0 if you take the standard deduction.',
    }),
  },
  outputs: {
    breakEven: f.text({
      label: 'Break-even',
      help: 'When the interest saved covers the closing costs.',
    }),
    months: f.optional(
      f.integer({
        label: 'Months to break even',
        unit: 'months',
        help: 'Until interest saved covers the costs.',
      }),
    ),
    saving: money('Monthly saving', 'Drop in the monthly payment. Negative when it rises.'),
    oldPayment: money('Current payment'),
    newPayment: money('New payment'),
    benefit: money('Net benefit over your stay'),
    lifetime: money('Lifetime interest saved, after costs'),
    paymentMonths: f.optional(
      f.number({
        label: 'Break-even on payments alone',
        unit: 'months',
        decimals: 1,
        help: 'Costs divided by the drop in payment. Blank if the payment doesn’t fall enough before either loan ends.',
      }),
    ),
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
    const keep = 1 - i.taxRate / 100;
    const simple = saving > 0 ? i.costs / (saving * keep) : null;
    const paymentMonths = simple !== null && simple <= Math.min(n0, n1) + 1e-9 ? simple : null;
    const net = (k: number) =>
      clean(
        p0 * Math.min(k, n0) -
          p1 * Math.min(k, n1) -
          cash -
          (remaining(loan1, r1, n1, k) - remaining(i.balance, r0, n0, k)),
        i.balance,
      );
    const end = Math.max(n0, n1);
    let months: number | null = i.costs === 0 ? 0 : null;
    for (let k = 1; months === null && k <= end; k++)
      if (clean((net(k) + i.costs) * keep - i.costs, i.balance) >= 0) months = k;
    const span = Math.ceil(end / 12);
    const path = [];
    for (let year = 0; year <= span; year++) path.push({ year, net: net(year * 12) });
    return {
      breakEven:
        months === null
          ? 'Not within the loan term'
          : months === 0
            ? 'Immediately'
            : duration(months),
      months,
      saving,
      oldPayment: p0,
      newPayment: p1,
      benefit: net(i.stay * 12),
      lifetime: net(end),
      paymentMonths,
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
        months: 22,
        paymentMonths: 20.9043,
        benefit: 19389.5773,
        lifetime: 32426.1313,
      },
      tolerance: 0.01,
    },
    {
      title: 'Federal Reserve worksheet example',
      inputs: { balance: 200000, oldRate: 6, oldMonths: 360, newRate: 5, costs: 2500, taxRate: 28 },
      outputs: {
        oldPayment: 1199.1,
        newPayment: 1073.64,
        saving: 125.46,
        paymentMonths: 27.68,
        months: 21,
      },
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
      outputs: {
        saving: 490,
        benefit: -2400,
        lifetime: -2400,
        months: null,
        paymentMonths: 4.898,
      },
      tolerance: 0.001,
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
      outputs: { months: null, paymentMonths: null, breakEven: 'Not within the loan term' },
    },
    {
      title: 'Shorter term with a higher payment',
      inputs: {
        balance: 250000,
        oldRate: 7,
        oldMonths: 300,
        newRate: 5.5,
        newYears: 15,
        costs: 5000,
      },
      outputs: {
        breakEven: '1 year, 4 months',
        months: 16,
        paymentMonths: null,
        saving: -275.7606,
        benefit: 30148.2097,
        lifetime: 157396.8434,
      },
      tolerance: 0.01,
    },
    {
      title: 'Savings too small to recover costs',
      inputs: {
        balance: 100000,
        oldRate: 6.5,
        oldMonths: 60,
        newRate: 6.25,
        newYears: 5,
        costs: 3000,
      },
      outputs: {
        breakEven: 'Not within the loan term',
        months: null,
        paymentMonths: null,
        lifetime: -2298.6808,
      },
      tolerance: 0.01,
    },
    {
      title: 'No closing costs',
      inputs: { balance: 100000, oldRate: 6, oldMonths: 240, newRate: 5, newYears: 20, costs: 0 },
      outputs: { breakEven: 'Immediately', months: 0, paymentMonths: 0 },
    },
  ],
});
