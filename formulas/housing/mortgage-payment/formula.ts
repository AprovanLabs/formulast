import { check, defineFormula, f } from 'formulast';
import {
  amount,
  clean,
  duration,
  extra,
  LENDER,
  loanRate,
  money,
  payment,
  pct,
  rate,
  remaining,
  term,
} from '../_shared/money';

export default defineFormula({
  title: 'Mortgage payment',
  summary:
    'Estimates the full monthly cost of a home loan, including taxes, insurance, HOA dues, and PMI.',
  about:
    'The payment a lender quotes is often principal and interest alone. This adds property tax, homeowners insurance, association dues, and private mortgage insurance. PMI applies when you put down less than 20% and is charged as a fixed share of the original loan. On most conventional US loans it ends automatically once the balance is scheduled to reach 78% of the original value, or at the midpoint of the term. FHA loans follow different rules. Taxes and insurance are held constant here.',
  tags: [
    'mortgage payment',
    'mortgage',
    'piti',
    'pmi',
    'home loan',
    'escrow',
    'hoa',
    'house payment',
    'amortization',
    'what will my monthly payment be',
  ],
  equation:
    'principal and interest = L × r ÷ (1 − (1 + r)^−n)\nmonthly total = P&I + (tax + insurance) ÷ 12 + HOA + L × PMI rate ÷ 12',
  sources: [
    {
      title:
        'Consumer Financial Protection Bureau, When can I remove private mortgage insurance (PMI) from my loan?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/when-can-i-remove-private-mortgage-insurance-pmi-from-my-loan-en-202/',
    },
  ],
  caution: LENDER,
  inputs: {
    price: amount('Home price'),
    down: f.money({ label: 'Down payment', min: 0, max: 1e10 }),
    rate: loanRate(),
    years: term(),
    tax: extra('Property tax per year'),
    insurance: extra('Home insurance per year'),
    hoa: extra('HOA dues per month'),
    pmiRate: rate('PMI rate per year', {
      max: 5,
      step: 0.05,
      default: 0.5,
      advanced: true,
      help: 'Charged only with less than 20% down.',
    }),
    pmiDrop: rate('PMI ends at loan-to-value of', {
      min: 50,
      max: 100,
      step: 1,
      default: 78,
      advanced: true,
      help: '78% is automatic in the US. You can usually ask at 80%.',
    }),
  },
  outputs: {
    total: money('Total monthly payment'),
    principalInterest: money('Principal and interest'),
    taxMonthly: money('Property tax'),
    insuranceMonthly: money('Home insurance'),
    hoaMonthly: money('HOA dues'),
    pmi: money('Mortgage insurance'),
    pmiEnds: f.text({ label: 'Mortgage insurance ends' }),
    loan: money('Loan amount'),
    downShare: pct('Down payment share', 1),
    interest: money('Total interest'),
    schedule: f.table({
      label: 'Yearly schedule',
      columns: {
        year: f.integer({ label: 'Year' }),
        principalPaid: money('Principal'),
        interestPaid: money('Interest'),
        balance: money('Balance'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'schedule',
    x: 'year',
    y: ['principalPaid', 'interestPaid'],
    title: 'Where each year’s loan payments go',
  },
  compute: (i) => {
    check(i.down < i.price, 'The down payment must be less than the price.', 'down');
    const loan = i.price - i.down;
    const r = i.rate / 1200;
    const n = i.years * 12;
    const pi = payment(loan, r, n);
    const hasPmi = loan > i.price * 0.8 * (1 + 1e-12) && i.pmiRate > 0;
    let months = 0;
    if (hasPmi) {
      const stop = (i.price * i.pmiDrop) / 100;
      while (months < n / 2 && remaining(loan, r, n, months) > stop * (1 + 1e-12)) months++;
    }
    const pmi = months > 0 ? (loan * i.pmiRate) / 1200 : 0;
    const schedule = [];
    let before = loan;
    for (let year = 1; year <= i.years; year++) {
      const balance = remaining(loan, r, n, year * 12);
      const principalPaid = before - balance;
      schedule.push({
        year,
        principalPaid,
        interestPaid: Math.max(0, clean(pi * 12 - principalPaid, loan)),
        balance,
      });
      before = balance;
    }
    return {
      total: pi + (i.tax + i.insurance) / 12 + i.hoa + pmi,
      principalInterest: pi,
      taxMonthly: i.tax / 12,
      insuranceMonthly: i.insurance / 12,
      hoaMonthly: i.hoa,
      pmi,
      pmiEnds: months > 0 ? `After ${duration(months)}` : 'Not charged',
      loan,
      downShare: (i.down / i.price) * 100,
      interest: Math.max(0, clean(pi * n - loan, loan)),
      schedule,
    };
  },
  examples: [
    {
      title: '10% down with PMI',
      inputs: { price: 400000, down: 40000, rate: 6.5, tax: 4800, insurance: 1800, hoa: 50 },
      outputs: {
        loan: 360000,
        principalInterest: 2275.4449,
        pmi: 150,
        total: 3025.4449,
        pmiEnds: 'After 9 years, 1 month',
        interest: 459160.1584,
      },
      tolerance: 0.001,
    },
    {
      title: '20% down, no PMI',
      inputs: { price: 375000, down: 75000, rate: 6, tax: 3600 },
      outputs: {
        principalInterest: 1798.65,
        total: 2098.65,
        pmi: 0,
        pmiEnds: 'Not charged',
        interest: 347514.57,
      },
      tolerance: 0.01,
    },
    {
      title: 'Asking to cancel at 80%',
      inputs: { price: 100000, down: 10000, rate: 0, years: 10, pmiRate: 1.2, pmiDrop: 80 },
      outputs: { principalInterest: 750, pmi: 90, pmiEnds: 'After 1 year, 2 months' },
    },
  ],
  refusals: [{ inputs: { price: 100000, down: 100000, rate: 5 }, message: 'less than the price' }],
});
