import { defineFormula, f } from 'formulast';
import { amount, extra, INVEST, loanRate, money, payment, pct, rate, term } from '../_shared/money';

export default defineFormula({
  title: 'Rental property cash flow',
  summary:
    'Estimates monthly cash flow on a rental property after vacancy, expenses, and the mortgage.',
  about:
    'This builds a first-year operating budget for a rental. Vacancy comes off the rent, then running costs and reserves for repairs and replacements, leaving net operating income. Subtracting the mortgage gives pre-tax cash flow. Management and reserve percentages apply to collected rent. Break-even occupancy is the share of the year the property must be let to cover every cost.',
  tags: [
    'rental property',
    'cash flow',
    'landlord',
    'real estate investing',
    'investment property',
    'noi',
    'buy to let',
    'cap rate',
    'how much cash flow will',
    'this rental make',
  ],
  equation:
    'collected = rent × (1 − vacancy)\nNOI = collected − fixed costs − collected × (management + reserves)\ncash flow = NOI − mortgage payment\nbreak-even occupancy = (fixed costs + mortgage) ÷ (rent × (1 − variable share))',
  caution: INVEST,
  inputs: {
    price: amount('Purchase price'),
    rent: amount('Monthly rent', { max: 1e8 }),
    downShare: rate('Down payment', { default: 25, step: 1 }),
    rate: loanRate('Mortgage rate', { default: 7 }),
    tax: extra('Property tax per year', { max: 1e9 }),
    insurance: extra('Insurance per year', { max: 1e9 }),
    other: extra('HOA, utilities, other per month', { max: 1e8 }),
    vacancy: rate('Vacancy', { max: 90, step: 1, default: 5 }),
    management: rate('Property management', { max: 30, step: 1, default: 8 }),
    reserves: rate('Repairs and replacements', { max: 50, step: 1, default: 10 }),
    years: term('Loan term', { advanced: true }),
    closing: extra('Closing costs and repairs', { advanced: true }),
  },
  outputs: {
    cashFlow: money('Monthly cash flow'),
    annual: money('Annual cash flow'),
    noi: money('Net operating income per year'),
    mortgage: money('Monthly mortgage payment'),
    expenses: money('Monthly operating expenses'),
    capRate: pct('Cap rate'),
    coc: f.optional(pct('Cash-on-cash return')),
    dscr: f.optional(f.number({ label: 'Debt service coverage', unit: '×', decimals: 2 })),
    breakEven: pct('Break-even occupancy', 1),
    budget: f.table({
      label: 'Operating budget',
      columns: {
        item: f.text({ label: 'Item' }),
        monthly: money('Monthly'),
        yearly: money('Yearly'),
      },
    }),
  },
  compute: (i) => {
    const down = (i.price * i.downShare) / 100;
    const loan = i.price - down;
    const mortgage = loan > 0 ? payment(loan, i.rate / 1200, i.years * 12) : 0;
    const collected = i.rent * (1 - i.vacancy / 100);
    const fixed = (i.tax + i.insurance) / 12 + i.other;
    const variable = (i.management + i.reserves) / 100;
    const manage = (collected * i.management) / 100;
    const reserve = (collected * i.reserves) / 100;
    const expenses = fixed + manage + reserve;
    const noi = collected - expenses;
    const cashFlow = noi - mortgage;
    const invested = down + i.closing;
    const row = (item: string, monthly: number) => ({ item, monthly, yearly: monthly * 12 });
    return {
      cashFlow,
      annual: cashFlow * 12,
      noi: noi * 12,
      mortgage,
      expenses,
      capRate: ((noi * 12) / i.price) * 100,
      coc: invested >= 0.01 ? ((cashFlow * 12) / invested) * 100 : null,
      dscr: mortgage >= 0.01 ? noi / mortgage : null,
      breakEven: ((fixed + mortgage) / (i.rent * (1 - variable))) * 100,
      budget: [
        row('Scheduled rent', i.rent),
        row('Vacancy loss', collected - i.rent),
        row('Property tax', -i.tax / 12),
        row('Insurance', -i.insurance / 12),
        row('HOA, utilities, other', -i.other),
        row('Management', -manage),
        row('Repairs and replacements', -reserve),
        row('Net operating income', noi),
        row('Mortgage', -mortgage),
        row('Cash flow', cashFlow),
      ],
    };
  },
  examples: [
    {
      title: 'Single-family rental',
      inputs: { price: 280000, rent: 2400, tax: 3000, insurance: 1500, other: 50, closing: 8000 },
      outputs: {
        mortgage: 1397.1352,
        expenses: 835.4,
        noi: 17335.2,
        cashFlow: 47.4648,
        coc: 0.7302,
        breakEven: 92.5882,
      },
      tolerance: 0.001,
    },
    {
      title: 'Bought with cash',
      inputs: {
        price: 200000,
        rent: 2000,
        downShare: 100,
        tax: 2400,
        vacancy: 0,
        management: 0,
        reserves: 10,
      },
      outputs: {
        cashFlow: 1600,
        noi: 19200,
        capRate: 9.6,
        coc: 9.6,
        dscr: null,
        breakEven: 11.1111,
      },
      tolerance: 0.001,
    },
  ],
});
