import { defineFormula, f } from 'formulast';
import { amount, extra, loanRate, money, payment, rate, term } from '../_shared/money';

export default defineFormula({
  title: 'Rent vs buy',
  summary:
    'Compares your wealth after renting or buying the same kind of home over the years you stay.',
  about:
    'Both paths spend the same cash. The renter invests the down payment and closing costs up front. Each month, whichever side has the lower housing bill invests the difference. At the end the owner sells, pays selling costs, and clears the mortgage. Property tax, insurance, and upkeep scale with the home’s value at the start of each year, and rent rises yearly. The break-even year is the first year-end at which buying comes out ahead. Income tax effects and mortgage insurance are left out, and small changes in appreciation can flip the answer.',
  tags: [
    'rent vs buy',
    'rent or buy',
    'buy vs rent',
    'home buying',
    'mortgage',
    'renting',
    'opportunity cost',
    'break even',
    'is it cheaper to rent or buy',
  ],
  equation:
    'owner wealth = sale price × (1 − selling costs) − loan balance + investments\nrenter wealth = invested upfront cash + invested monthly savings\nmonthly owner cost = P&I + value × (tax + insurance + upkeep) ÷ 12 + dues',
  caution: 'A projection that depends heavily on your assumptions, not financial advice.',
  inputs: {
    price: amount('Home price'),
    rent: amount('Monthly rent for a similar home', { max: 1e8 }),
    years: f.integer({
      label: 'Years you expect to stay',
      unit: 'years',
      min: 1,
      max: 40,
      default: 10,
    }),
    downShare: rate('Down payment', { default: 20, step: 1 }),
    rate: loanRate('Mortgage rate', { default: 6.5 }),
    appreciation: rate('Home appreciation per year', { min: -10, max: 20, default: 3 }),
    rentGrowth: rate('Rent increase per year', { min: -10, max: 20, default: 3 }),
    returns: rate('Investment return per year', { min: -10, max: 20, default: 6 }),
    loanYears: term('Loan term', { advanced: true }),
    taxRate: rate('Property tax per year', { max: 10, step: 0.1, default: 1.1, advanced: true }),
    insuranceRate: rate('Home insurance per year', {
      max: 10,
      step: 0.1,
      default: 0.5,
      advanced: true,
    }),
    upkeepRate: rate('Maintenance per year', { max: 10, step: 0.1, default: 1, advanced: true }),
    hoa: extra('HOA dues per month', { max: 1e7, advanced: true }),
    buyCosts: rate('Buying costs', { max: 20, step: 0.5, default: 3, advanced: true }),
    sellCosts: rate('Selling costs', { max: 20, step: 0.5, default: 6, advanced: true }),
  },
  outputs: {
    verdict: f.text({ label: 'Better outcome' }),
    advantage: money('Advantage of buying', 'Negative means renting leaves you ahead.'),
    ownerWealth: money('Wealth if you buy'),
    renterWealth: money('Wealth if you rent'),
    breakEven: f.text({ label: 'Buying pulls ahead' }),
    upfront: money('Cash needed to buy'),
    firstOwner: money('Owner’s cost in month one'),
    priceToRent: f.number({ label: 'Price-to-rent ratio', unit: '×', decimals: 1 }),
    path: f.table({
      label: 'Wealth by year',
      columns: {
        year: f.integer({ label: 'Year' }),
        buy: money('Buying'),
        renting: money('Renting'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'year',
    y: ['buy', 'renting'],
    title: 'Net wealth from each choice',
  },
  compute: (i) => {
    const loan = i.price * (1 - i.downShare / 100);
    const upfront = i.price - loan + (i.price * i.buyCosts) / 100;
    const r = i.rate / 1200;
    const n = i.loanYears * 12;
    const pi = loan > 0 ? payment(loan, r, n) : 0;
    const carry = (i.taxRate + i.insuranceRate + i.upkeepRate) / 1200;
    const grow = (1 + i.returns / 100) ** (1 / 12);
    const keep = 1 - i.sellCosts / 100;
    let balance = loan;
    let value = i.price;
    let rent = i.rent;
    let owner = 0;
    let renter = upfront;
    let month = 0;
    let cross = 0;
    const path = [{ year: 0, buy: value * keep - balance, renting: renter }];
    const horizon = Math.max(i.years, 30);
    for (let year = 1; year <= horizon; year++) {
      for (let m = 0; m < 12; m++) {
        month++;
        let due = value * carry + i.hoa;
        if (month <= n && loan > 0) {
          balance = month === n ? 0 : balance * (1 + r) - pi;
          due += pi;
        }
        owner *= grow;
        renter *= grow;
        if (due > rent) renter += due - rent;
        else owner += rent - due;
      }
      value *= 1 + i.appreciation / 100;
      rent *= 1 + i.rentGrowth / 100;
      const buy = value * keep - balance + owner;
      if (!cross && buy >= renter) cross = year;
      if (year <= i.years) path.push({ year, buy, renting: renter });
      else if (cross) break;
    }
    const end = path[i.years];
    const advantage = end.buy - end.renting;
    return {
      verdict: Math.abs(advantage) < 0.5 ? 'About the same' : advantage > 0 ? 'Buying' : 'Renting',
      advantage,
      ownerWealth: end.buy,
      renterWealth: end.renting,
      breakEven: cross ? `In year ${cross}` : `Not within ${horizon} years`,
      upfront,
      firstOwner: pi + i.price * carry + i.hoa,
      priceToRent: i.price / (i.rent * 12),
      path,
    };
  },
  examples: [
    {
      title: 'Ten years in a mid-priced home',
      inputs: { price: 450000, rent: 2600 },
      outputs: {
        upfront: 103500,
        ownerWealth: 263282.5736,
        renterWealth: 256641.8912,
        advantage: 6640.6824,
        breakEven: 'In year 10',
        firstOwner: 3250.4449,
      },
      tolerance: 0.01,
    },
    {
      title: 'Cash purchase, flat prices',
      inputs: {
        price: 240000,
        rent: 2000,
        years: 5,
        downShare: 100,
        appreciation: 0,
        rentGrowth: 0,
        returns: 0,
        taxRate: 1,
        insuranceRate: 0,
        upkeepRate: 0,
        buyCosts: 0,
        sellCosts: 0,
      },
      outputs: {
        ownerWealth: 348000,
        renterWealth: 240000,
        advantage: 108000,
        verdict: 'Buying',
        breakEven: 'In year 1',
        priceToRent: 10,
      },
    },
    {
      title: 'A short stay favors renting',
      inputs: { price: 600000, rent: 2200, years: 2 },
      outputs: { verdict: 'Renting', advantage: -79472.9554 },
      tolerance: 0.01,
    },
  ],
});
