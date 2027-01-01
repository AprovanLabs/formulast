import { check, defineFormula, f } from 'formulast';
import { annuity, clean, extra, money, payment, rate } from '../_shared/money';
import { LENDER, maybe } from '../_shared/payoff';

const TOP = 1e8;
const side = (label: string, help?: string, advanced?: boolean) =>
  extra(label, { max: TOP, help, advanced });

export default defineFormula({
  title: 'Auto loan',
  summary:
    'Works out the amount financed and monthly payment on a car loan, or the price a monthly budget allows.',
  about:
    'The amount you borrow is the price plus sales tax and fees, less your down payment, any rebate, and the value of your trade-in, plus whatever you still owe on that trade-in. Owing more than the trade-in is worth adds the shortfall to the new loan. Sales tax rules differ by state: most tax only the price after the trade-in, and most still tax the part a manufacturer rebate covers. Set the two switches under more options to match yours. Tax and fees are assumed to be rolled into the loan, and payments are fixed and monthly.',
  tags: [
    'car loan',
    'auto loan',
    'car payment',
    'trade-in',
    'amount financed',
    'negative equity',
    'vehicle financing',
    'how much car can i afford',
    'loan',
  ],
  equation:
    'tax = tax rate × (price − trade-in − rebate, where each is credited)\namount financed = price + tax + fees − down payment − rebate − trade-in + owed on trade-in\npayment = amount financed × r ÷ (1 − (1 + r)^−n), r = annual rate ÷ 12',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, Auto loan key terms',
      url: 'https://www.consumerfinance.gov/consumer-tools/auto-loans/answers/key-terms/',
    },
    {
      title:
        'Consumer Financial Protection Bureau, What factors into the price of a car or vehicle?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-factors-into-the-price-of-a-car-or-vehicle-en-723/',
    },
  ],
  caution: LENDER,
  inputs: {
    mode: f.choice({
      label: 'Find',
      default: 'payment',
      options: { payment: 'Payment for a price', price: 'Price for a monthly budget' },
    }),
    price: f.optional(
      f.money({ label: 'Vehicle price', min: 1, max: TOP, when: { mode: 'payment' } }),
    ),
    budget: f.optional(
      f.money({ label: 'Monthly budget', min: 1, max: TOP, when: { mode: 'price' } }),
    ),
    rate: rate('Interest rate', { max: 50 }),
    months: f.integer({ label: 'Loan term', unit: 'months', min: 1, max: 120, default: 60 }),
    down: side('Down payment'),
    tradeIn: side('Trade-in value'),
    owed: side('Owed on trade-in', 'The payoff amount on your current car loan.'),
    taxRate: rate('Sales tax rate', { max: 30, default: 0, step: 0.1 }),
    rebate: side('Rebate', 'Cash back from the maker or dealer.'),
    fees: side('Fees', 'Title, registration, and dealer fees rolled into the loan.'),
    tradeCredit: f.boolean({
      label: 'Trade-in lowers the taxable price',
      default: true,
      advanced: true,
    }),
    rebateCredit: f.boolean({
      label: 'Rebate lowers the taxable price',
      default: false,
      advanced: true,
    }),
  },
  outputs: {
    monthly: money('Monthly payment'),
    carPrice: maybe('Vehicle price you can afford'),
    financed: money('Amount financed'),
    interest: money('Total interest'),
    total: money('Total of payments'),
    tax: money('Sales tax'),
    equity: maybe('Trade-in equity', 'Negative when you owe more than the trade-in is worth.'),
    leftover: maybe('Cash left over', 'What remains when your credits exceed the cost.'),
  },
  headline: { mode: { payment: 'monthly', price: 'carPrice' } },
  compute: (i) => {
    const r = i.rate / 1200;
    const t = i.taxRate / 100;
    const credit = (i.tradeCredit ? i.tradeIn : 0) + (i.rebateCredit ? i.rebate : 0);
    const offset = i.fees - i.down - i.rebate - i.tradeIn + i.owed;
    const taxOn = (p: number) => t * Math.max(0, p - credit);

    let price: number;
    if (i.mode === 'payment') {
      check(i.price !== null, 'Enter the vehicle price.', 'price');
      price = i.price;
    } else {
      check(i.budget !== null, 'Enter your monthly budget.', 'budget');
      const target = i.budget * annuity(r, i.months) - offset;
      price = target <= credit ? target : (target + t * credit) / (1 + t);
      check(
        price > 0,
        'The fees and the amount owed on your trade-in use up this whole budget.',
        'budget',
      );
    }
    const tax = taxOn(price);
    const net = clean(price + tax + offset, price);
    const financed = Math.max(0, net);
    const monthly = financed > 0 ? payment(financed, r, i.months) : 0;
    const total = monthly * i.months;
    return {
      monthly,
      carPrice: i.mode === 'price' ? price : null,
      financed,
      interest: Math.max(0, clean(total - financed, financed)),
      total,
      tax,
      equity: i.tradeIn > 0 || i.owed > 0 ? i.tradeIn - i.owed : null,
      leftover: net < 0 ? -net : null,
    };
  },
  examples: [
    {
      title: 'New car with a trade-in',
      inputs: {
        price: 35000,
        rate: 6.5,
        months: 60,
        down: 4000,
        tradeIn: 8000,
        owed: 3000,
        taxRate: 7,
        rebate: 1500,
        fees: 800,
      },
      outputs: {
        monthly: 532.0036,
        financed: 27190,
        tax: 1890,
        interest: 4730.2142,
        equity: 5000,
      },
      tolerance: 0.001,
    },
    {
      title: 'What $500 a month buys',
      inputs: {
        mode: 'price',
        budget: 500,
        rate: 7,
        months: 72,
        down: 3000,
        tradeIn: 5000,
        taxRate: 6,
        fees: 500,
      },
      outputs: { carPrice: 35025.6813, financed: 29327.2221, monthly: 500 },
      tolerance: 0.001,
    },
    {
      title: 'Underwater trade-in, other tax rules',
      inputs: {
        price: 20000,
        rate: 0,
        months: 48,
        tradeIn: 6000,
        owed: 9000,
        taxRate: 8,
        rebate: 1000,
        tradeCredit: false,
        rebateCredit: true,
      },
      outputs: { financed: 23520, monthly: 490, interest: 0, equity: -3000 },
    },
    {
      title: 'Trade-in covers the whole price',
      inputs: { price: 10000, rate: 5, tradeIn: 12000, taxRate: 6 },
      outputs: { financed: 0, monthly: 0, tax: 0, leftover: 2000 },
    },
  ],
  refusals: [
    { inputs: { rate: 6 }, message: 'vehicle price' },
    {
      inputs: { mode: 'price', budget: 100, rate: 6, owed: 20000 },
      message: 'whole budget',
    },
  ],
});
