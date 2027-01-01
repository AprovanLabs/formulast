import { defineFormula, f } from 'formulast';
import {
  amount,
  clean,
  duration,
  LENDER,
  loanRate,
  money,
  payment,
  remaining,
  term,
} from '../_shared/money';

export default defineFormula({
  title: 'Biweekly mortgage savings',
  summary: 'Shows the interest and time saved by paying half a mortgage payment every two weeks.',
  about:
    'Paying half the monthly amount every two weeks makes 26 half payments, or 13 full payments, a year. The extra payment goes to principal. A true biweekly plan credits each payment on arrival and charges interest every two weeks. Many servicers instead hold the first half and apply one extra payment over the year, which is modeled here as adding one twelfth of a payment each month. Check that your servicer applies the extra to principal and charges no fee for it.',
  tags: [
    'biweekly mortgage',
    'bi-weekly payments',
    'accelerated payments',
    'mortgage',
    'early payoff',
    'extra payment',
    'fortnightly',
    'how much do payments save',
  ],
  equation:
    'biweekly payment = monthly payment ÷ 2\ntrue biweekly: 26 payments a year at annual rate ÷ 26\nmonthly equivalent: pay 13/12 of the payment each month',
  caution: LENDER,
  inputs: {
    loan: amount('Loan amount'),
    rate: loanRate(),
    years: term(),
    method: f.choice({
      label: 'How payments are applied',
      default: 'true',
      options: { true: 'Credited every two weeks', monthly: 'As extra principal each month' },
    }),
  },
  outputs: {
    saved: money('Interest saved'),
    sooner: f.text({ label: 'Paid off sooner by' }),
    payoff: f.text({ label: 'Paid off in' }),
    half: money('Biweekly payment'),
    monthly: money('Regular monthly payment'),
    regularInterest: money('Interest paying monthly'),
    fasterInterest: money('Interest paying biweekly'),
    path: f.table({
      label: 'Balance by year',
      columns: {
        year: f.integer({ label: 'Year' }),
        regular: money('Monthly'),
        faster: money('Biweekly'),
      },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'year', y: ['regular', 'faster'] },
  compute: ({ loan, rate, years, method }) => {
    const n = years * 12;
    const r = rate / 1200;
    const monthly = payment(loan, r, n);
    const per = method === 'true' ? 26 : 12;
    const pay = method === 'true' ? monthly / 2 : (monthly * 13) / 12;
    const step = rate / 100 / per;
    let balance = loan;
    let interest = 0;
    let count = 0;
    const path = [{ year: 0, regular: loan, faster: loan }];
    for (let year = 1; year <= years; year++) {
      for (let j = 0; j < per && balance > loan * 1e-12; j++) {
        const due = balance * step;
        interest += due;
        balance = Math.max(0, balance + due - pay);
        count++;
      }
      path.push({
        year,
        regular: remaining(loan, r, n, year * 12),
        faster: balance > loan * 1e-12 ? balance : 0,
      });
    }
    const regularInterest = Math.max(0, clean(monthly * n - loan, loan));
    const months = Math.round((count * 12) / per);
    return {
      saved: Math.max(0, regularInterest - interest),
      sooner: duration(Math.max(0, n - months)),
      payoff: duration(months),
      half: monthly / 2,
      monthly,
      regularInterest,
      fasterInterest: interest,
      path,
    };
  },
  examples: [
    {
      title: '30-year loan at 6.5%',
      inputs: { loan: 350000, rate: 6.5 },
      outputs: {
        monthly: 2212.2381,
        fasterInterest: 343596.9653,
        saved: 102808.7443,
        payoff: '24 years, 2 months',
      },
      tolerance: 0.01,
    },
    {
      title: 'Applied monthly instead',
      inputs: { loan: 350000, rate: 6.5, method: 'monthly' },
      outputs: { fasterInterest: 344606.7083, saved: 101799.0013, payoff: '24 years, 2 months' },
      tolerance: 0.01,
    },
    {
      title: 'No interest',
      inputs: { loan: 156000, rate: 0, years: 13, method: 'monthly' },
      outputs: { saved: 0, payoff: '12 years', sooner: '1 year', half: 500 },
    },
  ],
});
