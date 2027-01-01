import { defineFormula, f } from 'formulast';
import { amount, duration, growth, money, pct, rate } from '../_shared/money';

const LIMIT = 1200;

export default defineFormula({
  title: 'Retirement drawdown',
  summary:
    'Estimates how long a portfolio lasts with monthly withdrawals that rise with inflation.',
  about:
    'Each month you withdraw first and the rest earns that month’s return. Withdrawals step up once a year to keep pace with inflation. The sustainable withdrawal is the starting amount that would last exactly the number of years you plan for. A steady return hides the risk of poor markets early in retirement, which can drain savings much sooner. Include taxes in the withdrawal.',
  tags: [
    'retirement',
    'drawdown',
    'withdrawal',
    'how long will money last',
    'pension',
    'decumulation',
    'nest egg',
    'savings',
    'how long will savings last',
  ],
  equation:
    'each month: balance = (balance − withdrawal) × (1 + r)^(1/12)\nwithdrawal in year y = first withdrawal × (1 + inflation)^y',
  caution:
    'A projection with a steady return, not financial advice. Poor early returns can shorten this considerably.',
  inputs: {
    savings: amount('Retirement savings'),
    monthly: amount('Monthly withdrawal', { help: 'In the first year, before tax.' }),
    returns: rate('Annual return', { min: -10, max: 20, default: 5 }),
    inflation: rate('Annual inflation', { min: 0, max: 20, default: 2.5 }),
    horizon: f.integer({
      label: 'Years you need it to last',
      unit: 'years',
      min: 1,
      max: 80,
      default: 30,
    }),
  },
  outputs: {
    lasts: f.text({ label: 'Savings last' }),
    months: f.optional(f.integer({ label: 'Full months covered', unit: 'months' })),
    firstRate: pct('First-year withdrawal rate'),
    sustainable: money('Monthly withdrawal that lasts the horizon'),
    atHorizon: money('Left at the end of the horizon'),
    withdrawn: money('Withdrawn within the horizon'),
    path: f.table({
      label: 'Yearly balances',
      columns: {
        year: f.integer({ label: 'Year' }),
        balance: money('Balance'),
        real: money('In today’s money'),
      },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'year', y: ['balance', 'real'] },
  compute: ({ savings, monthly, returns, inflation, horizon }) => {
    const k = 1 + growth(returns / 100, 1 / 12);
    const inf = 1 + inflation / 100;
    // Present cost of withdrawing 1 a month, rising yearly, over the horizon.
    let cost = 0;
    let disc = 1;
    let level = 1;
    for (let m = 0; m < horizon * 12; m++) {
      if (m && m % 12 === 0) level *= inf;
      cost += level * disc;
      disc /= k;
    }
    let balance = savings;
    let draw = monthly;
    let months = 0;
    let withdrawn = 0;
    let atHorizon = 0;
    let prices = 1;
    const path = [{ year: 0, balance, real: balance }];
    const dust = savings * 1e-10;
    while (months < LIMIT) {
      if (months && months % 12 === 0) draw *= inf;
      const inHorizon = months < horizon * 12;
      if (balance < draw - dust) {
        if (inHorizon) withdrawn += balance;
        path.push({ year: Math.floor(months / 12) + 1, balance: 0, real: 0 });
        break;
      }
      balance = Math.max(0, balance - draw) * k;
      if (inHorizon) withdrawn += draw;
      months++;
      if (months === horizon * 12) atHorizon = balance <= dust ? 0 : balance;
      if (months % 12 === 0) {
        prices *= inf;
        path.push({
          year: months / 12,
          balance: balance <= dust ? 0 : balance,
          real: balance <= dust ? 0 : balance / prices,
        });
      }
    }
    const forever = months === LIMIT;
    return {
      lasts: forever ? '100 years or more' : duration(months),
      months: forever ? null : months,
      firstRate: ((monthly * 12) / savings) * 100,
      sustainable: savings / cost,
      atHorizon,
      withdrawn,
      path,
    };
  },
  examples: [
    {
      title: 'Typical retirement',
      inputs: { savings: 800000, monthly: 4000, returns: 5, inflation: 2.5 },
      outputs: {
        months: 259,
        lasts: '21 years, 7 months',
        firstRate: 6,
        sustainable: 3153.548,
        atHorizon: 0,
      },
      tolerance: 0.001,
    },
    {
      title: 'Cash under the mattress',
      inputs: { savings: 120000, monthly: 1000, returns: 0, inflation: 0, horizon: 20 },
      outputs: { months: 120, lasts: '10 years', sustainable: 500, withdrawn: 120000 },
    },
    {
      title: 'Living on the returns',
      inputs: { savings: 1000000, monthly: 2000, returns: 6, inflation: 2, horizon: 30 },
      outputs: { lasts: '100 years or more', months: null, atHorizon: 3308219.4431 },
      tolerance: 0.01,
    },
  ],
});
