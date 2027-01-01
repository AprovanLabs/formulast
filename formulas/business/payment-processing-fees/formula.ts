import { check, defineFormula, f } from 'formulast';

const MAX = 1e12;
const plain = (label: string, help?: string) => f.number({ label, help, decimals: 2 });

export default defineFormula({
  title: 'Payment processing fees',
  summary:
    'Works out the fee and payout on a card or wallet payment, or the charge that nets a target.',
  about:
    'Most card and wallet processors take a percentage of each payment plus a fixed amount. Enter the rates from your own agreement, since they vary by provider, country, and card type. Amounts are plain numbers, so any currency works as long as every amount uses the same one. To cover the fee, ask for the amount to charge: it is a little more than adding the fee to your target, because the processor also takes its percentage of that extra. Results keep full precision, and a processor that rounds each fee can differ by a cent. Check local rules and your agreement before passing card fees on to customers.',
  tags: [
    'credit card fees',
    'processing fee',
    'stripe fees',
    'square fees',
    'paypal fees',
    'merchant fees',
    'transaction fee',
    'gross up fee',
    'pass fees to customer',
    'how much to charge after fees',
  ],
  equation:
    'fee = charge × rate + fixed fee, up to any cap\npayout = charge − fee\ncharge for a target = (target + fixed fee) ÷ (1 − rate)\ncharge when capped = target + cap\neffective rate = fee ÷ charge × 100',
  sources: [
    { title: 'Stripe, Pricing and fees', url: 'https://stripe.com/pricing' },
    {
      title: 'Square, Understanding our fees',
      url: 'https://squareup.com/us/en/payments/our-fees',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Calculate',
      options: { payout: 'Payout from a charge', charge: 'Charge for a target payout' },
      default: 'payout',
    }),
    amount: f.optional(
      f.number({
        label: 'Amount charged',
        help: 'In any currency. Use the same currency for every amount.',
        min: 0.01,
        max: MAX,
        when: { mode: 'payout' },
      }),
    ),
    target: f.optional(
      f.number({
        label: 'Target payout',
        help: 'What you want to keep after fees, in any currency.',
        min: 0.01,
        max: MAX,
        when: { mode: 'charge' },
      }),
    ),
    rate: f.percent({ label: 'Percentage fee', min: 0, max: 50, step: 0.1 }),
    fixed: f.number({
      label: 'Fixed fee per payment',
      help: 'In the same currency. Enter 0 if there is none.',
      min: 0,
      max: MAX,
    }),
    cap: f.optional(
      f.number({
        label: 'Fee cap per payment',
        help: 'The most the processor takes from one payment, as with some bank transfers.',
        min: 0.01,
        max: MAX,
        advanced: true,
      }),
    ),
    count: f.integer({
      label: 'Number of payments',
      help: 'Totals this many payments of the same size.',
      min: 1,
      max: 1e7,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    payout: plain('Payout per payment'),
    charge: f.number({
      label: 'Amount charged per payment',
      decimals: 2,
      follows: { mode: { charge: { label: 'Amount to charge per payment' } } },
    }),
    fee: plain('Fee per payment'),
    effective: f.percent({ label: 'Effective fee rate', decimals: 2 }),
    totalCharged: f.optional(plain('Total charged')),
    totalFees: f.optional(plain('Total fees')),
    totalPayout: f.optional(plain('Total payout')),
  },
  headline: { mode: { charge: 'charge' } },
  compute: ({ mode, amount, target, rate, fixed, cap, count }) => {
    const r = rate / 100;
    const feeOn = (c: number) => Math.min(c * r + fixed, cap ?? Infinity);
    let charge: number;
    if (mode === 'payout') {
      check(amount !== null, 'Enter the amount charged.', 'amount');
      charge = amount;
      check(
        feeOn(charge) < charge,
        'The fees take the whole payment. Enter a larger amount.',
        'amount',
      );
    } else {
      check(target !== null, 'Enter the payout you want to receive.', 'target');
      charge = (target + fixed) / (1 - r);
      if (cap !== null && charge * r + fixed > cap) charge = target + cap;
    }
    const fee = feeOn(charge);
    const payout = charge - fee;
    const many = count > 1;
    return {
      payout,
      charge,
      fee,
      effective: (fee / charge) * 100,
      totalCharged: many ? charge * count : null,
      totalFees: many ? fee * count : null,
      totalPayout: many ? payout * count : null,
    };
  },
  examples: [
    {
      title: 'Stripe US cards, January 2027',
      inputs: { mode: 'payout', amount: 250, rate: 2.9, fixed: 0.3, count: 100 },
      outputs: {
        payout: 242.45,
        charge: 250,
        fee: 7.55,
        effective: 3.02,
        totalCharged: 25000,
        totalFees: 755,
        totalPayout: 24245,
      },
    },
    {
      title: 'Net 1,000 after fees',
      inputs: { mode: 'charge', target: 1000, rate: 2.9, fixed: 0.3 },
      outputs: {
        charge: 1030.17507724,
        fee: 30.17507724,
        payout: 1000,
        effective: 2.92912126,
        totalFees: null,
      },
    },
    {
      title: 'Square Free in person, January 2027',
      inputs: { amount: 40, rate: 2.6, fixed: 0.15 },
      outputs: { payout: 38.81, fee: 1.19, effective: 2.975 },
    },
    {
      title: 'Stripe US ACH with cap, January 2027',
      inputs: { amount: 5000, rate: 0.8, fixed: 0, cap: 5 },
      outputs: { payout: 4995, fee: 5, effective: 0.1 },
    },
    {
      title: 'Target payout with a capped fee',
      inputs: { mode: 'charge', target: 5000, rate: 0.8, fixed: 0, cap: 5 },
      outputs: { charge: 5005, fee: 5, payout: 5000 },
    },
    {
      title: 'Target payout below the cap',
      inputs: { mode: 'charge', target: 100, rate: 0.8, fixed: 0, cap: 5 },
      outputs: { charge: 100.80645161, fee: 0.80645161, payout: 100 },
    },
    {
      title: 'Percentage only',
      inputs: { amount: 10000, rate: 3.6, fixed: 0 },
      outputs: { payout: 9640, fee: 360, effective: 3.6 },
    },
  ],
  refusals: [
    { inputs: { amount: 0.25, rate: 2.9, fixed: 0.3 }, message: 'whole payment' },
    { inputs: { rate: 2.9, fixed: 0.3 }, message: 'amount charged' },
    { inputs: { mode: 'charge', amount: 100, rate: 2.9, fixed: 0.3 }, message: 'payout you want' },
  ],
});
