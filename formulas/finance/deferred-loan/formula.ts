import { defineFormula, f } from 'formulast';
import { amount, clean, extra, money, payment, rate } from '../_shared/money';
import { maybe } from '../_shared/payoff';

export default defineFormula({
  title: 'Loan with deferred payments',
  summary:
    'Finds the interest that builds up while payments are deferred and the payment once repayment starts.',
  about:
    'Student loans and some other loans let you postpone payments during school, a grace period, or a forbearance. Interest usually keeps accruing in the meantime. On US federal student loans it accrues as simple interest on the principal and may be added to the principal, or capitalized, when the deferment ends. Some private loans compound it monthly. Paying some or all of the interest during the deferral keeps the balance down. For a subsidized loan on which no interest accrues, set the deferral to zero. The whole amount is treated as borrowed at the start, and repayment is in equal monthly installments.',
  tags: [
    'student loan',
    'deferment',
    'deferred loan',
    'capitalized interest',
    'grace period',
    'forbearance',
    'accrued interest',
    'loan',
  ],
  equation:
    'simple: accrued = P × r × months deferred\ncompounded: accrued = P × ((1 + r)^months − 1)\nbalance at repayment = P + accrued − interest paid during deferral\npayment = balance × r ÷ (1 − (1 + r)^−n), r = annual rate ÷ 12',
  sources: [
    {
      title: '34 CFR 685.202, Charges for which Direct Loan Program borrowers are responsible',
      url: 'https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-685/subpart-B/section-685.202',
    },
  ],
  caution:
    'An estimate for planning. Whether and when interest is capitalized depends on your loan and servicer.',
  inputs: {
    principal: amount('Amount borrowed'),
    rate: rate('Interest rate', { max: 40 }),
    deferral: f.integer({
      label: 'Time before repayment',
      unit: 'months',
      min: 0,
      max: 180,
      help: 'Include any grace period. Four years of school and six months of grace is 54.',
    }),
    years: f.integer({ label: 'Repayment term', unit: 'years', min: 1, max: 30, default: 10 }),
    during: extra('Paid each month during deferral', {
      help: 'Applied to interest as it accrues. Anything beyond that month’s interest is ignored.',
    }),
    accrual: f.choice({
      label: 'Interest during deferral',
      default: 'simple',
      options: { simple: 'Simple, capitalized at the end', compound: 'Compounded monthly' },
    }),
  },
  outputs: {
    monthly: money('Monthly payment in repayment'),
    capitalized: money('Interest added to the balance'),
    start: money('Balance when repayment starts'),
    paidDuring: maybe('Interest paid during deferral'),
    repayInterest: money('Interest during repayment'),
    totalInterest: money('Total interest'),
    total: money('Total paid'),
    extraCost: maybe(
      'Extra cost of deferring',
      'Interest above what you would pay if you covered all interest during the deferral.',
    ),
    path: f.table({
      label: 'Balance over time',
      columns: {
        year: f.number({ label: 'Years', decimals: 1 }),
        owed: money('Owed'),
      },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'year', y: ['owed'], title: 'Balance owed' },
  compute: ({ principal, rate, deferral, years, during, accrual }) => {
    const r = rate / 1200;
    let unpaid = 0;
    let paidDuring = 0;
    const path = [{ year: 0, owed: principal }];
    for (let m = 1; m <= deferral; m++) {
      const due = (accrual === 'simple' ? principal : principal + unpaid) * r;
      const paid = Math.min(due, during);
      paidDuring += paid;
      unpaid += due - paid;
      if (m % 12 === 0 || m === deferral) path.push({ year: m / 12, owed: principal + unpaid });
    }
    const n = years * 12;
    const start = principal + unpaid;
    const monthly = payment(start, r, n);
    const repayInterest = Math.max(0, clean(monthly * n - start, start));
    let left = start;
    for (let m = 1; m <= n; m++) {
      left = m === n ? 0 : left * (1 + r) - monthly;
      if (m % 12 === 0) path.push({ year: (deferral + m) / 12, owed: Math.max(0, left) });
    }
    const totalInterest = unpaid + paidDuring + repayInterest;
    const covered = principal * r * deferral + (payment(principal, r, n) * n - principal);
    const capitalized = clean(unpaid, principal);
    return {
      monthly,
      capitalized,
      start,
      paidDuring: paidDuring > 0 ? paidDuring : null,
      repayInterest,
      totalInterest,
      total: principal + totalInterest,
      extraCost: capitalized > 0 ? Math.max(0, clean(totalInterest - covered, principal)) : null,
      path,
    };
  },
  examples: [
    {
      title: 'Student loan deferred 4.5 years',
      inputs: { principal: 30000, rate: 6.5, deferral: 54 },
      outputs: {
        capitalized: 8775,
        start: 38775,
        monthly: 440.282,
        repayInterest: 14058.874,
        totalInterest: 22833.874,
      },
      tolerance: 0.005,
    },
    {
      title: 'Paying $50 a month during deferral',
      inputs: { principal: 20000, rate: 6, deferral: 24, years: 5, during: 50 },
      outputs: { capitalized: 1200, paidDuring: 1200, start: 21200, monthly: 409.855 },
      tolerance: 0.005,
    },
    {
      title: 'Interest compounded monthly',
      inputs: { principal: 10000, rate: 12, deferral: 24, years: 3, accrual: 'compound' },
      outputs: { start: 12697.346, monthly: 421.734 },
      tolerance: 0.005,
    },
    {
      title: 'Covering all interest',
      inputs: { principal: 12000, rate: 10, deferral: 12, years: 1, during: 500 },
      outputs: { capitalized: 0, paidDuring: 1200, extraCost: null },
    },
  ],
});
