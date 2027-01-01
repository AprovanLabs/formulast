import { check, defineFormula, f } from 'formulast';
import { cashOut, currencyInput, either, fee } from '../_shared/currency';

export default defineFormula({
  title: 'Marketplace seller fees',
  summary:
    'Finds the fees, payout, and profit on an online marketplace sale, or the price that earns a target profit.',
  about:
    'Enter either a selling price or the profit you want, and the other is worked out. Marketplaces combine a commission on the sale, a payment processing charge, and flat fees per order, and many charge commission on the shipping the buyer pays as well. Payment fees here always apply to the full amount the buyer pays. Rates differ by marketplace and product category and change often, so copy them from your seller agreement. The examples use illustrative rates. Sales tax collected by the marketplace is left out.',
  tags: [
    'marketplace fees',
    'seller fees',
    'ebay fees',
    'etsy fees',
    'amazon referral fee',
    'selling fees',
    'commission',
    'what price should i sell at',
    'reseller profit',
  ],
  equation:
    'commission = max(rate × fee base, minimum commission)\nfees = commission + payment % × (price + shipping charged) + ad % × fee base + flat fees\nprofit = price + shipping charged − fees − item cost − shipping paid',
  headline: 'lead',
  solve: { inputs: ['price', 'target'], count: 1 },
  inputs: {
    currency: currencyInput,
    price: either('Selling price', 0.01, 'Fill in this or the target profit.'),
    target: either('Target profit', 0, 'Fill in this to find the price you need.'),
    cost: fee('Item cost'),
    commission: f.percent({ label: 'Commission or referral fee', min: 0, max: 90 }),
    payment: f.percent({ label: 'Payment processing', min: 0, max: 50, default: 0 }),
    fixed: fee('Flat fee per order'),
    listing: fee('Listing fee', undefined, true),
    fulfillment: fee('Fulfillment fee per order'),
    charged: fee('Shipping charged to buyer'),
    postage: fee('Shipping you pay'),
    ads: f.percent({
      label: 'Advertising fee',
      min: 0,
      max: 80,
      default: 0,
      advanced: true,
      help: 'Charged on the same base as commission.',
    }),
    minimum: fee('Minimum commission', undefined, true),
    onShipping: f.boolean({
      label: 'Commission applies to shipping',
      default: true,
      advanced: true,
    }),
  },
  outputs: {
    net: cashOut('Profit'),
    salePrice: cashOut('Selling price'),
    fees: cashOut('Total fees'),
    feeShare: f.percent({ label: 'Fees as a share of the sale', decimals: 1 }),
    payout: cashOut('Payout from the marketplace'),
    margin: f.percent({ label: 'Profit margin', decimals: 1 }),
    roi: f.optional(f.percent({ label: 'Return on item cost', decimals: 1 })),
    breakEven: cashOut('Break-even price'),
    parts: f.table({
      label: 'Fees',
      columns: { item: f.text({ label: 'Fee' }), amount: cashOut('Amount') },
    }),
    lead: f.text({ label: 'Leading result' }),
  },
  compute: (i) => {
    check(
      (i.price === null) !== (i.target === null),
      'Enter either a selling price or a target profit.',
      'price',
    );
    const c = i.commission / 100;
    const r = (i.payment + i.ads) / 100;
    check(c + r < 0.95, 'Percentage fees add up to 95% or more. Lower them.', 'commission');
    const s = i.charged;
    const sb = i.onShipping ? s : 0;
    const flat = i.fixed + i.listing + i.fulfillment;
    const comm = (p: number) => Math.max(c * (p + sb), i.minimum);
    const other = (p: number) => (i.payment / 100) * (p + s) + (i.ads / 100) * (p + sb);
    const profit = (p: number) => p + s - comm(p) - other(p) - flat - i.cost - i.postage;
    const solveFor = (goal: number) => {
      const need =
        goal + flat + i.cost + i.postage - s + (i.payment / 100) * s + (i.ads / 100) * sb;
      const p = (need + c * sb) / (1 - c - r);
      return c * (p + sb) >= i.minimum ? p : (need + i.minimum) / (1 - r);
    };
    const p = i.price ?? Math.max(0, solveFor(i.target!));
    check(p + s > 0, 'That target needs no revenue at all. Enter a higher target.', 'target');
    const parts = [
      { item: 'Commission', amount: comm(p) },
      { item: 'Payment processing', amount: (i.payment / 100) * (p + s) },
      { item: 'Advertising', amount: (i.ads / 100) * (p + sb) },
      { item: 'Flat and listing fees', amount: i.fixed + i.listing },
      { item: 'Fulfillment', amount: i.fulfillment },
    ].filter((x) => x.amount > 0);
    const fees = comm(p) + other(p) + flat;
    const net = profit(p);
    return {
      net,
      salePrice: p,
      fees,
      feeShare: (100 * fees) / (p + s),
      payout: p + s - fees,
      margin: (100 * net) / (p + s),
      roi: i.cost > 0 ? (100 * net) / i.cost : null,
      breakEven: Math.max(0, solveFor(0)),
      parts,
      lead: i.price === null ? 'salePrice' : 'net',
    };
  },
  examples: [
    {
      title: 'Handmade item with shipping',
      inputs: {
        price: 40,
        cost: 12,
        commission: 6.5,
        payment: 3,
        fixed: 0.25,
        listing: 0.2,
        charged: 5,
        postage: 6,
      },
      outputs: { net: 22.275, fees: 4.725, payout: 40.275 },
    },
    {
      title: 'Price for a target profit',
      inputs: { target: 10, cost: 8, commission: 15, minimum: 0.3, fulfillment: 4.5 },
      outputs: { salePrice: 26.47058824, fees: 8.470588235, net: 10 },
    },
    {
      title: 'Minimum commission applies',
      inputs: { target: 1, cost: 1, commission: 15, minimum: 1 },
      outputs: { salePrice: 3, fees: 1 },
    },
    {
      title: 'Ads and commission on the item only',
      inputs: {
        currency: 'GBP',
        price: 100,
        cost: 50,
        commission: 12,
        payment: 2.9,
        fixed: 0.3,
        charged: 8,
        postage: 10,
        ads: 5,
        onShipping: false,
      },
      outputs: { net: 27.568, fees: 20.432, breakEven: 65.58302122 },
    },
  ],
  refusals: [
    { inputs: { price: 10, target: 5, commission: 10 } },
    { inputs: { price: 10, commission: 60, ads: 40 }, message: '95%' },
  ],
});
