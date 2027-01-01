import { check, defineFormula, f, sum } from 'formulast';
import { amount, extra, LENDER, loanRate, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Home closing costs',
  summary: 'Adds up a buyer’s closing costs and prepaids to estimate the cash due at closing.',
  about:
    'Beyond the down payment, buyers pay lender and title fees, any transfer tax, and several costs in advance: a year of home insurance, a few months of tax and insurance for escrow, and interest from closing day to the end of that month. Credits from the seller or lender and the earnest money already deposited reduce what you bring. Fees vary widely by place and lender, so replace these with figures from your loan estimate.',
  tags: [
    'closing costs',
    'cash to close',
    'home buying',
    'settlement costs',
    'escrow',
    'prepaid interest',
    'transfer tax',
    'mortgage',
    'how much cash do i need to close',
  ],
  equation:
    'prepaid interest = loan × rate ÷ 365 × days\nescrow deposit = (tax + insurance) ÷ 12 × months\ncash to close = down payment + costs + prepaids − credits − earnest money',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, Closing Disclosure explainer',
      url: 'https://www.consumerfinance.gov/owning-a-home/closing-disclosure/',
    },
  ],
  caution: LENDER,
  inputs: {
    price: amount('Purchase price'),
    down: f.money({ label: 'Down payment', min: 0, max: 1e10 }),
    origination: rate('Lender fees and points', {
      max: 10,
      step: 0.125,
      default: 1,
      help: 'As a share of the loan.',
    }),
    title: extra('Title, settlement, and appraisal', { default: 3000 }),
    transfer: rate('Transfer tax paid by buyer', {
      max: 20,
      step: 0.1,
      default: 0,
      help: 'As a share of the price.',
    }),
    tax: extra('Property tax per year', { default: 4000 }),
    insurance: extra('Home insurance per year', { default: 1800 }),
    credits: extra('Seller and lender credits'),
    earnest: extra('Earnest money already paid'),
    rate: loanRate('Mortgage rate', { default: 6.5, advanced: true }),
    days: f.integer({
      label: 'Days of prepaid interest',
      unit: 'days',
      min: 0,
      max: 31,
      default: 15,
      advanced: true,
    }),
    escrow: f.integer({
      label: 'Escrow deposit',
      unit: 'months',
      min: 0,
      max: 14,
      default: 3,
      advanced: true,
    }),
    other: extra('Other fees', {
      advanced: true,
      help: 'Inspection, recording, HOA transfer, and similar.',
    }),
  },
  outputs: {
    cash: money('Cash to close'),
    total: money('Closing costs and prepaids'),
    share: pct('Share of the purchase price'),
    fees: money('Fees and taxes'),
    prepaids: money('Prepaids and escrow'),
    items: f.table({
      label: 'Itemized costs',
      columns: {
        item: f.text({ label: 'Item' }),
        group: f.text({ label: 'Group' }),
        cost: money('Amount'),
      },
    }),
  },
  compute: (i) => {
    check(i.down <= i.price, 'The down payment cannot exceed the price.', 'down');
    const loan = i.price - i.down;
    const fee = (item: string, cost: number) => ({ item, group: 'Fees', cost });
    const pre = (item: string, cost: number) => ({ item, group: 'Prepaids', cost });
    const feeRows = [
      fee('Lender fees and points', (loan * i.origination) / 100),
      fee('Title, settlement, appraisal', i.title),
      fee('Transfer tax', (i.price * i.transfer) / 100),
      fee('Other fees', i.other),
    ];
    const preRows = [
      pre('First year of insurance', i.insurance),
      pre('Escrow deposit', loan > 0 ? ((i.tax + i.insurance) / 12) * i.escrow : 0),
      pre('Prepaid interest', ((loan * i.rate) / 100 / 365) * i.days),
    ];
    const fees = sum(feeRows.map((r) => r.cost));
    const prepaids = sum(preRows.map((r) => r.cost));
    const total = fees + prepaids;
    return {
      cash: i.down + total - i.credits - i.earnest,
      total,
      share: (total / i.price) * 100,
      fees,
      prepaids,
      items: [...feeRows, ...preRows].filter((r) => r.cost > 0),
    };
  },
  examples: [
    {
      title: 'Typical financed purchase',
      inputs: {
        price: 400000,
        down: 35000,
        tax: 4200,
        insurance: 1800,
        earnest: 5000,
        credits: 3000,
        days: 10,
      },
      outputs: { fees: 6650, prepaids: 3950, total: 10600, share: 2.65, cash: 37600 },
    },
    {
      title: 'Cash purchase with transfer tax',
      inputs: {
        price: 300000,
        down: 300000,
        title: 1500,
        transfer: 0.5,
        insurance: 1200,
        other: 500,
      },
      outputs: { fees: 3500, prepaids: 1200, total: 4700, cash: 304700 },
    },
  ],
  refusals: [{ inputs: { price: 100000, down: 150000 }, message: 'cannot exceed' }],
});
