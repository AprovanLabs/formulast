import { check, defineFormula, f } from 'formulast';
import { amount, annuity, extra, LENDER, loanRate, money, pct, rate, term } from '../_shared/money';

export default defineFormula({
  title: 'Home affordability',
  summary: 'Estimates the highest home price your income, debts, and down payment can support.',
  about:
    'Lenders cap housing costs in two ways: as a share of gross income on their own, and together with your other debt payments. The classic guideline is 28% and 36%, though many loan programs allow more. The lower of the two caps sets your monthly budget, which must cover principal, interest, property tax, insurance, dues, and mortgage insurance when you put down under 20%. This is a ceiling. A comfortable budget is often lower.',
  tags: [
    'home affordability',
    'how much house',
    'mortgage',
    'debt to income',
    'dti',
    '28/36 rule',
    'home buying',
    'borrowing power',
    'how much house can i afford',
  ],
  equation:
    'budget = min(income × housing cap, income × total cap − debts)\nbudget = (price − down) × (loan factor + PMI) + price × tax ÷ 12 + insurance + dues',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, What is a debt-to-income ratio?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/',
    },
  ],
  caution: LENDER,
  inputs: {
    income: amount('Gross annual income', { help: 'Household income before tax.' }),
    debts: extra('Monthly debt payments', { help: 'Car, student, and card minimums.' }),
    down: f.money({ label: 'Down payment', min: 0, max: 1e10 }),
    rate: loanRate(),
    years: term(),
    taxRate: rate('Property tax per year', {
      max: 10,
      step: 0.1,
      default: 1.1,
      help: 'As a share of the home price.',
    }),
    insurance: extra('Home insurance per year', { default: 1800 }),
    hoa: extra('HOA dues per month', { advanced: true }),
    frontEnd: rate('Cap on housing costs', {
      min: 5,
      max: 80,
      step: 1,
      default: 28,
      advanced: true,
    }),
    backEnd: rate('Cap on all debt payments', {
      min: 5,
      max: 80,
      step: 1,
      default: 36,
      advanced: true,
    }),
    pmiRate: rate('PMI rate per year', { max: 5, step: 0.05, default: 0.5, advanced: true }),
  },
  outputs: {
    price: money('Highest home price'),
    loan: money('Loan amount'),
    budget: money('Monthly housing budget'),
    limit: f.text({ label: 'What limits you' }),
    principalInterest: money('Principal and interest'),
    otherCosts: money('Tax, insurance, dues, and PMI'),
    dti: pct('Debt-to-income ratio at this price', 1),
    downShare: pct('Down payment share', 1),
  },
  compute: (i) => {
    const gross = i.income / 12;
    const front = (gross * i.frontEnd) / 100;
    const back = (gross * i.backEnd) / 100 - i.debts;
    const budget = Math.min(front, back);
    const fixed = i.insurance / 12 + i.hoa;
    check(
      budget > fixed,
      'Your debts and fixed housing costs use up the whole budget under these caps.',
      'debts',
    );
    const k = 1 / annuity(i.rate / 1200, i.years * 12);
    const t = i.taxRate / 1200;
    const room = budget - fixed;
    let price = (room + i.down * k) / (k + t);
    let m = 0;
    if (price < i.down) price = t > 0 ? Math.min(i.down, room / t) : i.down;
    else if (i.down < price * 0.2) {
      m = i.pmiRate / 1200;
      // Mortgage insurance can pull the price back, but never below the 20%-down price.
      const withPmi = (room + i.down * (k + m)) / (k + m + t);
      if (withPmi <= i.down * 5) {
        price = i.down * 5;
        m = 0;
      } else price = withPmi;
    }
    const loan = Math.max(0, price - i.down);
    const pi = loan * k;
    const other = price * t + fixed + loan * m;
    return {
      price,
      loan,
      budget,
      limit: back < front ? 'The cap on all debt payments' : 'The cap on housing costs',
      principalInterest: pi,
      otherCosts: other,
      dti: ((pi + other + i.debts) / gross) * 100,
      downShare: price > 0 ? (Math.min(i.down, price) / price) * 100 : 0,
    };
  },
  examples: [
    {
      title: 'Household earning $120,000',
      inputs: { income: 120000, debts: 500, down: 60000, rate: 6.5 },
      outputs: {
        budget: 2800,
        price: 399037.8103,
        loan: 339037.8103,
        principalInterest: 2142.9496,
        dti: 33,
      },
      tolerance: 0.01,
    },
    {
      title: 'Limited by other debts',
      inputs: { income: 72000, debts: 1000, down: 100000, rate: 6, taxRate: 1.2, insurance: 1200 },
      outputs: { budget: 1160, limit: 'The cap on all debt payments', price: 237230.9741, dti: 36 },
      tolerance: 0.01,
    },
    {
      title: 'Loan only, no interest',
      inputs: { income: 60000, down: 0, rate: 0, years: 10, taxRate: 0, insurance: 0, pmiRate: 0 },
      outputs: { price: 168000, loan: 168000, dti: 28 },
    },
  ],
  refusals: [
    { inputs: { income: 50000, debts: 2000, down: 10000, rate: 6 }, message: 'whole budget' },
  ],
});
