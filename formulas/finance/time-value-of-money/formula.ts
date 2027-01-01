import { check, defineFormula, f, refuse, solve } from 'formulast';
import { annuity, clean, growth, MAX, pct, sinking } from '../_shared/money';

const PER = { annually: 1, semiannually: 2, quarterly: 4, monthly: 12, weekly: 52 };
const HUGE = 1e15;

const cash = (label: string, help: string) =>
  f.optional(f.money({ label, min: -MAX, max: MAX, help }));
const out = (label: string) => f.money({ label });

/** Future value, in the spreadsheet sign convention, of a present value and level payments. */
const futureOf = (r: number, n: number, pmt: number, pv: number, due: number) =>
  -(pv * (1 + growth(r, n)) + pmt * (due ? 1 + r : 1) * sinking(r, n));

/** The periodic rate that balances the cash flows, searching outward from zero. */
function rateOf(n: number, pmt: number, pv: number, fv: number, due: number) {
  const gap = (r: number) => futureOf(r, n, pmt, pv, due) - fv;
  const scale = Math.max(Math.abs(pv), Math.abs(fv), Math.abs(pmt * n), 1);
  if (Math.abs(gap(0)) <= 1e-12 * scale) return 0;
  const span = Math.min(600, 600 / Math.max(n, 1) + 1);
  const top = Math.min(10, Math.expm1(span));
  const bottom = Math.max(-0.99, Math.expm1(-span));
  const scan = (end: number) => {
    let lo = 0;
    for (let k = 1; k <= 60; k++) {
      const hi = end * (k / 60) ** 3;
      const found = solve(gap, lo, hi);
      if (found !== null) return found;
      lo = hi;
    }
    return null;
  };
  return scan(top) ?? scan(bottom);
}

export default defineFormula({
  title: 'Time value of money',
  summary:
    'Solves for the interest rate, number of periods, payment, present value, or future value from the other four.',
  about:
    'This works like the five keys on a financial calculator or the RATE, NPER, PMT, PV, and FV functions in a spreadsheet. Fill in any four and leave the one you want blank. Signs show direction: money you pay out is negative and money you receive is positive. For a loan, enter the amount borrowed as a positive present value, the payment as negative, and 0 as the future value. The rate is a nominal annual rate divided evenly across the periods in a year. A solved number of periods can be fractional. When cash flows change direction more than once, more than one rate can fit, and the one nearest zero on the positive side is shown.',
  tags: [
    'tvm',
    'time value of money',
    'interest rate',
    'financial calculator',
    'nper',
    'pmt',
    'future value',
    'present value',
    'what interest rate am i paying',
    'annuity',
  ],
  equation:
    'PV × (1 + r)^n + PMT × (1 + r × type) × ((1 + r)^n − 1) ÷ r + FV = 0\nr = annual rate ÷ periods per year; type = 1 for payments at the start, else 0',
  sources: [
    {
      title: 'Microsoft, RATE function',
      url: 'https://support.microsoft.com/en-us/excel/functions/rate-function',
    },
    {
      title: 'Microsoft, NPER function',
      url: 'https://support.microsoft.com/en-us/excel/functions/nper-function',
    },
    {
      title: 'Microsoft, PMT function',
      url: 'https://support.microsoft.com/en-us/excel/functions/pmt-function',
    },
  ],
  inputs: {
    rate: f.optional(f.percent({ label: 'Annual interest rate', min: -50, max: 1000, step: 0.25 })),
    periods: f.optional(
      f.number({
        label: 'Number of periods',
        min: 0.01,
        max: 5000,
        help: 'Total count of payments, such as 60 for five years of monthly payments.',
      }),
    ),
    payment: cash('Payment each period', 'Negative when you pay, positive when you receive.'),
    present: cash('Present value', 'Positive for money borrowed, negative for money invested.'),
    future: cash('Future value', 'The balance at the end. Use 0 for a loan paid in full.'),
    frequency: f.choice({
      label: 'Periods',
      default: 'monthly',
      options: {
        monthly: 'Monthly',
        annually: 'Yearly',
        semiannually: 'Twice a year',
        quarterly: 'Quarterly',
        weekly: 'Weekly',
      },
    }),
    timing: f.choice({
      label: 'Payments made at',
      default: 'end',
      options: { end: 'End of each period', start: 'Start of each period' },
    }),
  },
  outputs: {
    solved: f.text({ label: 'Solved for' }),
    outRate: pct('Annual interest rate', 4),
    outPeriods: f.number({ label: 'Number of periods', decimals: 2 }),
    outPayment: out('Payment each period'),
    outPresent: out('Present value'),
    outFuture: out('Future value'),
    years: f.number({ label: 'Length', unit: 'years', decimals: 2 }),
    totalPaid: out('Sum of all payments'),
    interest: f.money({
      label: 'Net interest',
      help: 'Sum of all cash flows. Positive is interest earned, negative is interest paid.',
    }),
  },
  headline: 'solved',
  solve: { inputs: ['rate', 'periods', 'payment', 'present', 'future'], count: 4 },
  compute: (i) => {
    const given = [i.rate, i.periods, i.payment, i.present, i.future].filter((v) => v !== null);
    check(given.length === 4, 'Fill in exactly four of the five values and leave one blank.');
    const k = PER[i.frequency];
    const due = i.timing === 'start' ? 1 : 0;
    let r = (i.rate ?? 0) / 100 / k;
    let n = i.periods ?? 0;
    let pmt = i.payment ?? 0;
    let pv = i.present ?? 0;
    let fv = i.future ?? 0;
    const d = due ? 1 + r : 1;
    let solved: string;

    if (i.rate !== null)
      check(
        Math.abs(n * Math.log1p(r)) < 600,
        'That rate over so many periods grows beyond what can be computed.',
        'periods',
      );

    if (i.rate === null) {
      solved = 'outRate';
      const flows = [pmt, pv, fv];
      check(
        flows.some((v) => v > 0) && flows.some((v) => v < 0),
        'At least one amount must be positive and one negative. Enter money paid out as negative.',
      );
      const found = rateOf(n, pmt, pv, fv, due);
      if (found === null) refuse('No interest rate balances these cash flows.');
      r = found;
    } else if (i.periods === null) {
      solved = 'outPeriods';
      if (Math.abs(r) < 1e-12) {
        check(pmt !== 0, 'With no interest and no payments, the balance never changes.', 'payment');
        n = -(pv + fv) / pmt;
      } else {
        const ratio = (pmt * d - fv * r) / (pmt * d + pv * r);
        check(ratio > 0 && Number.isFinite(ratio), 'These payments never reach that future value.');
        n = Math.log(ratio) / Math.log1p(r);
      }
      check(n > 0, 'These cash flows move away from the future value. Check their signs.');
      check(n <= 1e6, 'Reaching that future value takes more than a million periods.');
    } else if (i.payment === null) {
      solved = 'outPayment';
      pmt = -(fv + pv * (1 + growth(r, n))) / (d * sinking(r, n));
    } else if (i.present === null) {
      solved = 'outPresent';
      pv = -(fv * (1 + growth(r, -n)) + pmt * d * annuity(r, n));
    } else {
      solved = 'outFuture';
      fv = futureOf(r, n, pmt, pv, due);
    }
    const totalPaid = pmt * n;
    const scale = Math.max(Math.abs(pv), Math.abs(fv), Math.abs(totalPaid));
    check(scale < HUGE, 'The result is too large to be meaningful. Check the rate and periods.');
    return {
      solved,
      outRate: r * k * 100,
      outPeriods: n,
      outPayment: clean(pmt, scale),
      outPresent: clean(pv, scale),
      outFuture: clean(fv, scale),
      years: n / k,
      totalPaid,
      interest: clean(pv + fv + totalPaid, scale),
    };
  },
  examples: [
    {
      title: 'Rate on an $8,000 loan',
      inputs: { periods: 48, payment: -200, present: 8000, future: 0 },
      outputs: { solved: 'outRate', outRate: 9.2418, interest: -1600, years: 4 },
      tolerance: 0.0001,
    },
    {
      title: 'Payment on a $10,000 loan',
      inputs: { rate: 8, periods: 10, present: 10000, future: 0 },
      outputs: { solved: 'outPayment', outPayment: -1037.03 },
      tolerance: 0.01,
    },
    {
      title: 'Monthly saving to reach $50,000',
      inputs: { rate: 6, periods: 216, present: 0, future: 50000 },
      outputs: { outPayment: -129.08 },
      tolerance: 0.01,
    },
    {
      title: 'Months to save $10,000, paid in advance',
      inputs: { rate: 12, payment: -100, present: -1000, future: 10000, timing: 'start' },
      outputs: { solved: 'outPeriods', outPeriods: 59.6738657 },
      tolerance: 0.000001,
    },
    {
      title: 'Months to save $10,000',
      inputs: { rate: 12, payment: -100, present: -1000, future: 10000 },
      outputs: { outPeriods: 60.0821229 },
      tolerance: 0.000001,
    },
    {
      title: 'Value of savings after 10 years',
      inputs: { rate: 5, periods: 120, payment: -300, present: -10000 },
      outputs: { solved: 'outFuture', outFuture: 63054.78, totalPaid: -36000 },
      tolerance: 0.01,
    },
    {
      title: 'Present value of $500 a month',
      inputs: { rate: 8, periods: 240, payment: 500, future: 0 },
      outputs: { solved: 'outPresent', outPresent: -59777.15 },
      tolerance: 0.01,
    },
    {
      title: 'Interest-free yearly loan',
      inputs: { periods: 5, payment: -200, present: 1000, future: 0, frequency: 'annually' },
      outputs: { outRate: 0, interest: 0, years: 5 },
    },
  ],
  refusals: [
    { inputs: { rate: 5, periods: 10 }, message: 'exactly four' },
    {
      inputs: { periods: 48, payment: 200, present: 8000, future: 0 },
      message: 'one negative',
    },
    {
      inputs: { rate: 12, payment: -50, present: 10000, future: 0 },
      message: 'never reach',
    },
  ],
});
