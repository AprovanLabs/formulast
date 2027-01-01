import { defineFormula, f } from 'formulast';
import { amount, annuity, loanRate, MAX, money, payment, term } from '../_shared/money';

export default defineFormula({
  title: 'Debt service coverage ratio',
  summary:
    'Calculates the debt service coverage ratio on a property loan and the largest loan it supports.',
  about:
    'The debt service coverage ratio compares a property’s net operating income with its yearly loan payments. At 1.0 the income exactly covers the payments. Commercial and investor lenders commonly look for 1.20 to 1.25 or more. Some lenders on small rentals divide gross rent by the full housing payment instead, which gives a different number, so check which definition applies.',
  tags: [
    'dscr',
    'debt service coverage ratio',
    'debt coverage',
    'dscr loan',
    'commercial mortgage',
    'rental property',
    'noi',
    'does rent cover debt service',
  ],
  equation:
    'DSCR = net operating income ÷ annual debt service\nlargest loan = (NOI ÷ required DSCR ÷ 12) × (1 − (1 + r)^−n) ÷ r',
  sources: [
    {
      title: 'OCC, Comptroller’s Handbook: Commercial Real Estate Lending',
      url: 'https://www.occ.gov/publications-and-resources/publications/comptrollers-handbook/files/commercial-real-estate-lending/index-commercial-real-estate-lending.html',
    },
  ],
  caution: 'An estimate for screening. Each lender sets its own definition and minimum.',
  inputs: {
    noi: f.money({ label: 'Net operating income per year', min: -MAX, max: MAX }),
    loan: amount('Loan amount'),
    rate: loanRate(),
    years: term('Amortization period', { default: 25 }),
    required: f.number({
      label: 'Lender’s minimum DSCR',
      unit: '×',
      min: 0.5,
      max: 5,
      step: 0.05,
      default: 1.25,
    }),
  },
  outputs: {
    dscr: f.number({ label: 'Debt service coverage ratio', unit: '×', decimals: 2 }),
    verdict: f.text({ label: 'Against the minimum' }),
    service: money('Annual debt service'),
    surplus: money('Cash flow after debt service'),
    maxLoan: money('Largest loan at the minimum'),
    neededNoi: money('Income needed for this loan'),
  },
  compute: ({ noi, loan, rate, years, required }) => {
    const r = rate / 1200;
    const n = years * 12;
    const service = payment(loan, r, n) * 12;
    const dscr = noi / service;
    return {
      dscr,
      verdict:
        dscr >= required - 1e-12
          ? 'Meets the minimum'
          : dscr >= 1
            ? 'Covers payments but misses the minimum'
            : 'Income falls short of payments',
      service,
      surplus: noi - service,
      maxLoan: (Math.max(0, noi) / required / 12) * annuity(r, n),
      neededNoi: service * required,
    };
  },
  examples: [
    {
      title: 'Apartment loan',
      inputs: { noi: 150000, loan: 1200000, rate: 7 },
      outputs: {
        service: 101776.2044,
        dscr: 1.4738,
        maxLoan: 1414869.0339,
        verdict: 'Meets the minimum',
      },
      tolerance: 0.001,
    },
    {
      title: 'Thin coverage',
      inputs: { noi: 13200, loan: 120000, rate: 0, years: 10 },
      outputs: {
        dscr: 1.1,
        service: 12000,
        surplus: 1200,
        maxLoan: 105600,
        neededNoi: 15000,
        verdict: 'Covers payments but misses the minimum',
      },
    },
    {
      title: 'Shortfall',
      inputs: { noi: 9000, loan: 120000, rate: 0, years: 10 },
      outputs: { dscr: 0.75, verdict: 'Income falls short of payments' },
    },
  ],
});
