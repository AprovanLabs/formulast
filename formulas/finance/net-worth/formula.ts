import { defineFormula, f, sum } from 'formulast';
import { extra, money, pct } from '../_shared/money';

export default defineFormula({
  title: 'Net worth',
  summary: 'Subtracts everything you owe from everything you own to find your personal net worth.',
  about:
    'Net worth is a snapshot of your finances on one day. Value property and vehicles at what they would sell for now, and list loans at their payoff balance. Liquid net worth counts only cash and investments you could reach soon, less debts other than the mortgage. A negative figure is common early in a career or with student loans. The trend over time says more than any single reading.',
  tags: [
    'net worth',
    'assets',
    'liabilities',
    'wealth',
    'personal balance sheet',
    'debt',
    'liquid net worth',
    'what is my net worth',
  ],
  equation:
    'net worth = total assets − total liabilities\nliquid net worth = cash + investments − (liabilities − mortgage)\ndebt ratio = liabilities ÷ assets',
  inputs: {
    cash: f.money({ label: 'Cash and bank accounts', min: 0, max: 1e10 }),
    investments: extra('Investments', { help: 'Brokerage and other non-retirement accounts.' }),
    retirement: extra('Retirement accounts'),
    property: extra('Home and other property'),
    vehicles: extra('Vehicles'),
    otherAssets: extra('Other assets', { advanced: true }),
    mortgage: extra('Mortgage balance'),
    studentLoans: extra('Student loans'),
    autoLoans: extra('Auto loans'),
    cards: extra('Credit card balances'),
    otherDebts: extra('Other debts', { advanced: true }),
  },
  outputs: {
    netWorth: money('Net worth'),
    assets: money('Total assets'),
    liabilities: money('Total liabilities'),
    liquid: money('Liquid net worth'),
    homeEquity: money('Home equity'),
    debtRatio: f.optional(pct('Debt as a share of assets', 1)),
    breakdown: f.table({
      label: 'Breakdown',
      columns: {
        item: f.text({ label: 'Item' }),
        group: f.text({ label: 'Type' }),
        value: money('Amount'),
      },
    }),
  },
  compute: (i) => {
    const own: [string, number][] = [
      ['Cash', i.cash],
      ['Investments', i.investments],
      ['Retirement', i.retirement],
      ['Property', i.property],
      ['Vehicles', i.vehicles],
      ['Other assets', i.otherAssets],
    ];
    const owe: [string, number][] = [
      ['Mortgage', i.mortgage],
      ['Student loans', i.studentLoans],
      ['Auto loans', i.autoLoans],
      ['Credit cards', i.cards],
      ['Other debts', i.otherDebts],
    ];
    const assets = sum(own.map((x) => x[1]));
    const liabilities = sum(owe.map((x) => x[1]));
    const rows = (list: [string, number][], group: string) =>
      list.filter((x) => x[1] > 0).map(([item, value]) => ({ item, group, value }));
    return {
      netWorth: assets - liabilities,
      assets,
      liabilities,
      liquid: i.cash + i.investments - (liabilities - i.mortgage),
      homeEquity: i.property - i.mortgage,
      debtRatio: assets >= 0.01 ? (liabilities / assets) * 100 : null,
      breakdown: [...rows(own, 'Asset'), ...rows(owe, 'Liability')],
    };
  },
  examples: [
    {
      title: 'Homeowner with a car loan',
      inputs: {
        cash: 15000,
        investments: 25000,
        retirement: 90000,
        property: 400000,
        vehicles: 20000,
        mortgage: 280000,
        autoLoans: 12000,
        cards: 3000,
      },
      outputs: {
        assets: 550000,
        liabilities: 295000,
        netWorth: 255000,
        liquid: 25000,
        homeEquity: 120000,
      },
    },
    {
      title: 'Recent graduate',
      inputs: { cash: 4000, retirement: 6000, studentLoans: 35000 },
      outputs: { netWorth: -25000, liquid: -31000, debtRatio: 350 },
    },
    {
      title: 'Nothing owned',
      inputs: { cash: 0, cards: 500 },
      outputs: { netWorth: -500, debtRatio: null },
    },
  ],
});
