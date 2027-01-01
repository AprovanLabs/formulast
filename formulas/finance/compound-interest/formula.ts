import { defineFormula, f } from 'formulast';

const PER_YEAR = { annually: 1, quarterly: 4, monthly: 12, daily: 365 };

export default defineFormula({
  title: 'Compound interest',
  summary: 'Projects how savings grow with compounding interest and regular deposits.',
  about:
    'Interest earns interest of its own, so a balance grows faster the longer it sits. Deposits arrive at the end of each month. The rate is assumed constant, and taxes and fees are ignored. Set an inflation rate to see the result in today’s money.',
  tags: ['savings', 'future value', 'apy', 'investing', 'growth', 'retirement'],
  equation: 'balance after t years = P × (1 + r/k)^(k·t)\nAPY = (1 + r/k)^k − 1',
  inputs: {
    start: f.money({ label: 'Starting balance', min: 0, max: 1e11 }),
    monthly: f.money({ label: 'Monthly deposit', min: 0, max: 1e9, default: 0 }),
    rate: f.percent({ label: 'Annual interest rate', min: -50, max: 100, step: 0.25 }),
    years: f.integer({ label: 'Time invested', unit: 'years', min: 1, max: 100 }),
    compounding: f.choice({
      label: 'Compounding',
      default: 'monthly',
      options: { annually: 'Annually', quarterly: 'Quarterly', monthly: 'Monthly', daily: 'Daily' },
    }),
    inflation: f.percent({ label: 'Inflation', min: 0, max: 50, default: 0, advanced: true }),
  },
  outputs: {
    balance: f.money({ label: 'Final balance' }),
    deposited: f.money({ label: 'Total deposited' }),
    earned: f.money({ label: 'Interest earned' }),
    apy: f.percent({ label: 'Effective annual yield', decimals: 2 }),
    real: f.money({ label: 'In today’s money' }),
    growth: f.table({
      label: 'Yearly balances',
      columns: {
        year: f.integer({ label: 'Year' }),
        value: f.money({ label: 'Balance' }),
        paidIn: f.money({ label: 'Deposited' }),
      },
    }),
  },
  chart: { type: 'line', table: 'growth', x: 'year', y: ['value', 'paidIn'] },
  compute: ({ start, monthly, rate, years, compounding, inflation }) => {
    const k = PER_YEAR[compounding];
    const yearly = (1 + rate / 100 / k) ** k;
    const factor = yearly ** (1 / 12);
    let balance = start;
    const growth = [{ year: 0, value: start, paidIn: start }];
    for (let year = 1; year <= years; year++) {
      for (let m = 0; m < 12; m++) balance = balance * factor + monthly;
      growth.push({ year, value: balance, paidIn: start + monthly * 12 * year });
    }
    const deposited = start + monthly * 12 * years;
    return {
      balance,
      deposited,
      earned: balance - deposited,
      apy: (yearly - 1) * 100,
      real: balance / (1 + inflation / 100) ** years,
      growth,
    };
  },
  examples: [
    {
      title: 'Steady saving',
      inputs: { start: 10000, monthly: 300, rate: 6, years: 20 },
      outputs: { balance: 171714.31, deposited: 82000, apy: 6.1678 },
      tolerance: 0.01,
    },
    {
      title: 'Lump sum, yearly',
      inputs: { start: 1000, rate: 10, years: 2, compounding: 'annually' },
      outputs: { balance: 1210, earned: 210 },
    },
  ],
});
