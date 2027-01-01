import { check, defineFormula, f, sum } from 'formulast';
import { clean, dollars, duration, impliedRate, money, payment, pct, rate } from '../_shared/money';
import { maybe, payDown } from '../_shared/payoff';

export default defineFormula({
  title: 'Debt consolidation',
  summary:
    'Compares keeping several debts with replacing them by one consolidation loan, fees included.',
  about:
    'Consolidating replaces several balances with a single fixed-rate loan. This compares the interest left on your current debts, paid at their present monthly amounts, with the interest and origination fee on the new loan. The fee is added to the loan balance. A longer term can lower the monthly payment and still cost more overall, so the result also shows what happens if you keep paying your current total toward the new loan. Current payments and rates are held fixed, and no new borrowing is assumed.',
  tags: [
    'debt consolidation',
    'consolidation loan',
    'personal loan',
    'combine debts',
    'credit card debt',
    'debt',
    'should i consolidate my debt',
  ],
  equation:
    'new loan = total balance × (1 + fee)\nsavings = interest left on current debts − (interest on new loan + fee)\nweighted rate = Σ (balance × rate) ÷ total balance',
  sources: [
    {
      title:
        'Consumer Financial Protection Bureau, What do I need to know about consolidating my credit card debt?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-do-i-need-to-know-if-im-thinking-about-consolidating-my-credit-card-debt-en-1861/',
    },
  ],
  caution:
    'An estimate for planning. Consolidating can remove protections on some loans, such as federal student loans.',
  inputs: {
    debts: f.table({
      label: 'Current debts',
      min: 1,
      max: 15,
      columns: {
        name: f.text({ label: 'Debt', maxLength: 40, default: '' }),
        balance: f.money({ label: 'Balance', min: 1, max: 1e9 }),
        rate: f.percent({ label: 'Rate', min: 0, max: 100 }),
        payment: f.money({ label: 'Monthly payment', min: 1, max: 1e9 }),
      },
    }),
    newRate: rate('New loan interest rate'),
    newMonths: f.integer({ label: 'New loan term', unit: 'months', min: 1, max: 360 }),
    fee: rate('Origination fee', { max: 20, default: 0, help: 'Added to the loan balance.' }),
  },
  outputs: {
    saved: money('Savings from consolidating', 'Negative when the new loan costs more.'),
    verdict: f.text({ label: 'Comparison' }),
    newPayment: money('New monthly payment'),
    oldPayment: money('Current monthly payments'),
    change: money('Drop in monthly payment', 'Negative when the payment rises.'),
    oldCost: money('Interest on current debts'),
    newCost: money('Interest and fee on new loan'),
    oldTime: f.text({ label: 'Debt-free keeping current debts' }),
    newTime: f.text({ label: 'Debt-free with new loan' }),
    loan: money('New loan amount'),
    averageRate: pct('Weighted average current rate'),
    apr: f.optional(pct('New loan APR with fee')),
    sameSaved: maybe(
      'Savings if you keep paying the same',
      'Paying your current monthly total toward the new loan.',
    ),
    sameTime: f.optional(f.text({ label: 'Debt-free at that payment' })),
    path: f.table({
      label: 'Balance over time',
      columns: {
        month: f.integer({ label: 'Month' }),
        current: money('Current debts'),
        consolidated: money('New loan'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'month',
    y: ['current', 'consolidated'],
    title: 'Balance owed',
  },
  compute: ({ debts, newRate, newMonths, fee }) => {
    const runs = debts.map((d, i) => {
      const r = d.rate / 1200;
      const name = d.name.trim() || `debt ${i + 1}`;
      check(
        d.payment > d.balance * r,
        `The payment on ${name} must exceed its monthly interest of ${dollars(d.balance * r)}.`,
        'debts',
      );
      const run = payDown(d.balance, d.payment, () => r);
      check(run.finished, `Paying off ${name} takes more than 50 years at this payment.`, 'debts');
      return run;
    });
    const owed = sum(debts.map((d) => d.balance));
    const oldPayment = sum(debts.map((d) => d.payment));
    const oldCost = sum(runs.map((x) => x.interest));
    const oldMonths = Math.max(...runs.map((x) => x.months));

    const charged = (owed * fee) / 100;
    const loan = owed + charged;
    const r = newRate / 1200;
    const newPayment = payment(loan, r, newMonths);
    const newCost = Math.max(0, clean(newPayment * newMonths - owed, owed));
    const saved = clean(oldCost - newCost, owed);
    const implied = fee === 0 ? r : impliedRate(owed, newPayment, newMonths);

    let sameSaved: number | null = null;
    let sameTime: string | null = null;
    if (oldPayment > loan * r) {
      const same = payDown(loan, oldPayment, () => r);
      if (same.finished) {
        sameSaved = clean(oldCost - same.interest - charged, owed);
        sameTime = duration(same.months);
      }
    }

    const span = Math.max(oldMonths, newMonths);
    const step = Math.ceil(span / 60);
    const fresh = payDown(loan, newPayment, () => r).balances;
    const path = [];
    for (let m = 0; ; m = Math.min(span, m + step)) {
      path.push({
        month: m,
        current: sum(runs.map((x) => x.balances[m] ?? 0)),
        consolidated: m >= newMonths ? 0 : (fresh[m] ?? 0),
      });
      if (m === span) break;
    }
    return {
      saved,
      verdict:
        Math.abs(saved) < 0.005
          ? 'Both cost the same.'
          : saved > 0
            ? `Consolidating saves ${dollars(saved)}.`
            : `Consolidating costs ${dollars(-saved)} more.`,
      newPayment,
      oldPayment,
      change: clean(oldPayment - newPayment, owed),
      oldCost,
      newCost,
      oldTime: duration(oldMonths),
      newTime: duration(newMonths),
      loan,
      averageRate: sum(debts.map((d) => d.balance * d.rate)) / owed,
      apr: implied === null ? null : implied * 1200,
      sameSaved,
      sameTime,
      path,
    };
  },
  examples: [
    {
      title: 'Three debts into one 4-year loan',
      inputs: {
        debts: [
          { name: 'Card A', balance: 6000, rate: 24, payment: 200 },
          { name: 'Card B', balance: 4000, rate: 20, payment: 130 },
          { name: 'Personal loan', balance: 5000, rate: 12, payment: 160 },
        ],
        newRate: 11,
        newMonths: 48,
        fee: 5,
      },
      outputs: {
        oldCost: 5935.866,
        newCost: 4539.215,
        saved: 1396.651,
        newPayment: 407.067,
        oldPayment: 490,
        loan: 15750,
        averageRate: 18.9333,
        oldTime: '3 years, 11 months',
        sameSaved: 2191.693,
        sameTime: '3 years, 3 months',
      },
      tolerance: 0.005,
    },
    {
      title: 'A fee on interest-free debt costs more',
      inputs: {
        debts: [{ name: 'Medical', balance: 1200, rate: 0, payment: 100 }],
        newRate: 0,
        newMonths: 24,
        fee: 10,
      },
      outputs: { saved: -120, newPayment: 55, change: 45, sameSaved: -120 },
    },
  ],
  refusals: [
    {
      inputs: {
        debts: [{ name: 'Card', balance: 10000, rate: 24, payment: 100 }],
        newRate: 10,
        newMonths: 36,
      },
      message: 'monthly interest',
    },
  ],
});
