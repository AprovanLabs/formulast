import { check, defineFormula, f } from 'formulast';
import { amount, dollars, duration, money, payment, rate } from '../_shared/money';

const LIMIT = 1200;

export default defineFormula({
  title: 'Credit card payoff',
  summary:
    'Estimates how long a fixed monthly payment takes to clear a card balance, and the interest.',
  about:
    'Enter a balance and the fixed amount you plan to pay. Interest is added once a month at one twelfth of the APR, and no new purchases are made. The result is compared with paying only a shrinking minimum, modeled as that month’s interest plus a percentage of the balance, with a dollar floor. Issuers actually accrue interest daily and set their own minimums, so statements will differ a little.',
  tags: [
    'credit card payoff',
    'credit card',
    'debt',
    'minimum payment',
    'payoff',
    'apr',
    'interest',
    'debt free',
    'how long will it take',
    'pay off my credit card',
  ],
  equation:
    'months = −ln(1 − r × balance ÷ payment) ÷ ln(1 + r)\nminimum payment = max(floor, interest + percent × balance)\nr = APR ÷ 12',
  caution: 'An estimate for planning. Your issuer’s figures may differ.',
  inputs: {
    balance: amount('Card balance', { max: 1e8 }),
    apr: rate('APR', { max: 100 }),
    monthly: amount('Monthly payment', { max: 1e8 }),
    target: f.integer({
      label: 'Alternative: pay off within',
      unit: 'months',
      min: 1,
      max: 600,
      default: 36,
      help: 'Shows the payment needed to finish in this many months.',
    }),
    minimumShare: rate('Minimum payment, share of balance', {
      min: 0.5,
      max: 20,
      default: 1,
      advanced: true,
      help: 'Charged on top of that month’s interest.',
    }),
    minimumFloor: f.money({
      label: 'Smallest minimum payment',
      min: 5,
      max: 10000,
      default: 25,
      advanced: true,
    }),
  },
  outputs: {
    payoff: f.text({ label: 'Paid off in' }),
    months: f.integer({ label: 'Number of payments' }),
    interest: money('Total interest'),
    total: money('Total paid'),
    forTarget: money('Payment to meet your target'),
    minimumTime: f.text({ label: 'Paying only the minimum' }),
    minimumInterest: money('Interest paying only the minimum'),
    saved: money('Interest saved over the minimum'),
    path: f.table({
      label: 'Balance over time',
      columns: {
        month: f.integer({ label: 'Month' }),
        owed: money('Your payment'),
        owedMinimum: money('Minimum only'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'month',
    y: ['owed', 'owedMinimum'],
    title: 'Balance remaining',
  },
  compute: ({ balance, apr, monthly, target, minimumShare, minimumFloor }) => {
    const r = apr / 1200;
    check(
      monthly > balance * r,
      `Pay more than ${dollars(balance * r)} a month to cover the interest.`,
      'monthly',
    );
    const run = (pay: (owed: number, due: number) => number) => {
      const track = [balance];
      let owed = balance;
      let interest = 0;
      while (owed > 1e-7 && track.length <= LIMIT) {
        const due = owed * r;
        interest += due;
        owed = Math.max(0, owed + due - pay(owed, due));
        track.push(owed);
      }
      return { track, interest, months: track.length - 1, done: owed <= 1e-7 };
    };
    const mine = run(() => monthly);
    check(mine.done, 'That payment takes more than 100 years. Try a larger one.', 'monthly');
    const least = run((owed, due) => Math.max(minimumFloor, due + (owed * minimumShare) / 100));
    const end = Math.max(mine.months, least.months);
    const every = Math.ceil(end / 60);
    const path = [];
    for (let m = 0; ; m = Math.min(end, m + every)) {
      path.push({ month: m, owed: mine.track[m] ?? 0, owedMinimum: least.track[m] ?? 0 });
      if (m === end) break;
    }
    return {
      payoff: duration(mine.months),
      months: mine.months,
      interest: mine.interest,
      total: balance + mine.interest,
      forTarget: payment(balance, r, target),
      minimumTime: least.done ? duration(least.months) : 'More than 100 years',
      minimumInterest: least.interest,
      saved: least.interest - mine.interest,
      path,
    };
  },
  examples: [
    {
      title: '$6,000 balance at 22%',
      inputs: { balance: 6000, apr: 22, monthly: 250 },
      outputs: {
        months: 32,
        interest: 1979.0489,
        forTarget: 229.1427,
        minimumInterest: 9933.1102,
        minimumTime: '20 years, 9 months',
      },
      tolerance: 0.001,
    },
    {
      title: 'Cleared in two payments',
      inputs: { balance: 1000, apr: 12, monthly: 600, target: 12 },
      outputs: { months: 2, interest: 14.1, total: 1014.1, forTarget: 88.8488 },
      tolerance: 0.001,
    },
    {
      title: 'Zero-interest promotion',
      inputs: { balance: 1000, apr: 0, monthly: 300, target: 10 },
      outputs: { months: 4, interest: 0, forTarget: 100, minimumTime: '3 years, 4 months' },
    },
  ],
  refusals: [{ inputs: { balance: 10000, apr: 24, monthly: 150 }, message: 'cover the interest' }],
});
