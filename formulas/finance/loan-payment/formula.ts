import { defineFormula, f, plural } from 'formulast';

export default defineFormula({
  title: 'Loan payment',
  summary: 'Works out the monthly payment on a fixed-rate loan and how extra payments shorten it.',
  about:
    'A fixed-rate installment loan is repaid in equal monthly payments. Early payments go mostly to interest and later ones mostly to principal. Anything extra each month goes straight to principal. The result leaves out fees, taxes, and insurance.',
  tags: ['amortization', 'mortgage', 'car loan', 'interest', 'repayment', 'debt'],
  equation: 'payment = P × r ÷ (1 − (1 + r)^−n)\nr = annual rate ÷ 12, n = number of months',
  caution: 'An estimate for planning. Your lender’s figures may differ.',
  inputs: {
    principal: f.money({ label: 'Loan amount', min: 1, max: 1e10 }),
    rate: f.percent({ label: 'Annual interest rate', min: 0, max: 100, step: 0.25 }),
    years: f.integer({ label: 'Term', unit: 'years', min: 1, max: 50 }),
    extra: f.money({ label: 'Extra each month', min: 0, max: 1e10, default: 0 }),
  },
  outputs: {
    payment: f.money({ label: 'Monthly payment' }),
    interest: f.money({ label: 'Total interest' }),
    total: f.money({ label: 'Total paid' }),
    payoff: f.text({ label: 'Paid off in' }),
    saved: f.money({ label: 'Interest saved by paying extra' }),
    schedule: f.table({
      label: 'Yearly schedule',
      columns: {
        year: f.integer({ label: 'Year' }),
        principalPaid: f.money({ label: 'Principal' }),
        interestPaid: f.money({ label: 'Interest' }),
        balance: f.money({ label: 'Balance' }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'schedule',
    x: 'year',
    y: ['principalPaid', 'interestPaid'],
    title: 'Where each year’s payments go',
  },
  compute: ({ principal, rate, years, extra }) => {
    const r = rate / 1200;
    const n = years * 12;
    const payment = r === 0 ? principal / n : (principal * r) / -Math.expm1(-n * Math.log1p(r));
    let balance = principal;
    let interest = 0;
    let months = 0;
    const schedule = [];
    for (let year = 1; year <= years && balance > 1e-7; year++) {
      let p = 0;
      let i = 0;
      for (let m = 0; m < 12 && balance > 1e-7; m++) {
        const due = balance * r;
        months++;
        const paid = months === n ? balance : Math.min(balance, payment + extra - due);
        balance -= paid;
        p += paid;
        i += due;
      }
      interest += i;
      schedule.push({ year, principalPaid: p, interestPaid: i, balance: Math.max(0, balance) });
    }
    const y = Math.floor(months / 12);
    const m = months % 12;
    return {
      payment,
      interest,
      total: principal + interest,
      payoff: [y && plural(y, 'year'), m && plural(m, 'month')].filter(Boolean).join(', '),
      saved: extra > 0 ? Math.max(0, payment * n - principal - interest) : 0,
      schedule,
    };
  },
  examples: [
    {
      title: '30-year mortgage',
      inputs: { principal: 300000, rate: 6, years: 30 },
      outputs: { payment: 1798.65, interest: 347514.57, payoff: '30 years' },
      tolerance: 0.01,
    },
    {
      title: 'Interest-free',
      inputs: { principal: 12000, rate: 0, years: 2, extra: 500 },
      outputs: { payment: 500, interest: 0, payoff: '1 year' },
    },
    {
      title: 'Car loan with extra',
      inputs: { principal: 25000, rate: 7.5, years: 5, extra: 100 },
      outputs: { payment: 500.95 },
      tolerance: 0.01,
    },
  ],
});
