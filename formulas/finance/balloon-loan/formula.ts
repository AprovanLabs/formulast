import { check, defineFormula, f } from 'formulast';
import { amount, clean, money, payment, pct, rate, remaining } from '../_shared/money';

export default defineFormula({
  title: 'Balloon loan payment',
  summary: 'Works out the monthly payment and the lump sum due at the end of a balloon loan.',
  about:
    'A balloon loan sets its monthly payment as if it ran for a long amortization period, then calls the whole remaining balance due much earlier. An interest-only version repays no principal until the end. The final payment shown combines the last regular payment with the balloon. Borrowers usually need to sell or refinance to pay it, which is risky if rates rise or the asset loses value.',
  tags: [
    'balloon loan',
    'balloon payment',
    'interest only',
    'amortization',
    'loan',
    'commercial loan',
    'partially amortized',
    'how big will my balloon payment',
  ],
  equation:
    'payment = P × r ÷ (1 − (1 + r)^−N), N = amortization months\nballoon = P × (1 + r)^n − payment × ((1 + r)^n − 1) ÷ r, n = months until due',
  caution: 'An estimate for planning. Your lender’s figures may differ.',
  inputs: {
    principal: amount('Loan amount'),
    rate: rate('Annual interest rate', { max: 50 }),
    interestOnly: f.boolean({ label: 'Interest-only payments', default: false }),
    amortization: f.integer({
      label: 'Amortization period',
      unit: 'years',
      min: 1,
      max: 50,
      default: 30,
      when: { interestOnly: false },
    }),
    term: f.integer({ label: 'Balloon due after', unit: 'years', min: 1, max: 50, default: 7 }),
  },
  outputs: {
    balloon: money('Balloon amount'),
    monthly: money('Monthly payment'),
    finalPayment: money('Final payment including balloon'),
    interest: money('Interest paid before the balloon'),
    repaid: money('Principal repaid before the balloon'),
    share: pct('Share of loan left as balloon', 1),
    schedule: f.table({
      label: 'Yearly balances',
      columns: {
        year: f.integer({ label: 'Year' }),
        balance: money('Balance'),
        interestPaid: money('Interest to date'),
      },
    }),
  },
  chart: { type: 'line', table: 'schedule', x: 'year', y: ['balance', 'interestPaid'] },
  compute: ({ principal, rate, amortization, term, interestOnly }) => {
    check(
      interestOnly || term <= amortization,
      'The balloon must fall due within the amortization period.',
      'term',
    );
    const r = rate / 1200;
    const n = term * 12;
    const monthly = interestOnly ? principal * r : payment(principal, r, amortization * 12);
    const left = (k: number) =>
      interestOnly ? principal : k >= amortization * 12 ? 0 : remaining(principal, r, monthly, k);
    const cost = (k: number) => Math.max(0, clean(monthly * k - (principal - left(k)), principal));
    const balloon = left(n);
    const schedule = [];
    for (let year = 0; year <= term; year++)
      schedule.push({ year, balance: left(year * 12), interestPaid: cost(year * 12) });
    return {
      balloon,
      monthly,
      finalPayment: monthly + balloon,
      interest: cost(n),
      repaid: principal - balloon,
      share: (balloon / principal) * 100,
      schedule,
    };
  },
  examples: [
    {
      title: 'Seven-year balloon on a 30-year schedule',
      inputs: { principal: 250000, rate: 6.5, amortization: 30, term: 7 },
      outputs: {
        monthly: 1580.1701,
        balloon: 226040.612,
        interest: 108774.8969,
        finalPayment: 227620.782,
      },
      tolerance: 0.001,
    },
    {
      title: 'Interest-only',
      inputs: { principal: 120000, rate: 6, term: 5, interestOnly: true },
      outputs: { monthly: 600, balloon: 120000, interest: 36000, repaid: 0, share: 100 },
    },
    {
      title: 'No interest',
      inputs: { principal: 12000, rate: 0, amortization: 10, term: 4 },
      outputs: { monthly: 100, balloon: 7200, interest: 0 },
    },
  ],
  refusals: [
    {
      inputs: { principal: 1000, rate: 5, amortization: 5, term: 6 },
      message: 'within the amortization',
    },
  ],
});
