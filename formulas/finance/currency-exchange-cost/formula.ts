import { check, defineFormula, f } from 'formulast';

const num = (label: string, help?: string) => f.number({ label, help, decimals: 2 });
const fee = (label: string, help: string) =>
  f.number({ label, help, min: 0, max: 1e10, default: 0 });

export default defineFormula({
  title: 'Currency exchange cost',
  summary: 'Reveals the markup hidden in an exchange rate and the total cost once fees are added.',
  about:
    'Exchange providers often advertise low or zero fees and earn their money from a rate worse than the mid-market rate, the midpoint between buying and selling prices that financial sites quote. Enter both rates the same way round: units of the currency you get for one unit of the currency you pay. The sending fee comes out of what you pay, and any receiving fee comes out of what arrives.',
  tags: [
    'currency exchange',
    'foreign exchange',
    'fx',
    'forex',
    'exchange rate markup',
    'remittance',
    'money transfer',
    'spread',
    'travel money',
    'what is exchange really costing',
  ],
  equation:
    'received = (paid − sending fee) × offered rate − receiving fee\nmarkup = 1 − offered rate ÷ mid-market rate\ntotal cost = paid − received ÷ mid-market rate',
  inputs: {
    paid: f.number({
      label: 'Amount you pay',
      min: 0.01,
      max: 1e12,
      help: 'In the currency you send, fees included.',
    }),
    mid: f.number({
      label: 'Mid-market rate',
      min: 1e-6,
      max: 1e9,
      step: 0.01,
      help: 'Units received per 1 unit paid.',
    }),
    offered: f.number({
      label: 'Offered rate',
      min: 1e-6,
      max: 1e9,
      step: 0.01,
      help: 'Quoted the same way as the mid-market rate.',
    }),
    sendFee: fee('Sending fee', 'In the currency you pay.'),
    receiveFee: fee('Receiving fee', 'In the currency you get.'),
  },
  outputs: {
    cost: num('Total cost', 'In the currency you pay.'),
    costShare: f.percent({ label: 'Cost as a share of what you pay', decimals: 2 }),
    received: num('Amount received'),
    fair: num('Received at the mid-market rate'),
    shortfall: num('Shortfall in the currency received'),
    markup: f.percent({ label: 'Rate markup', decimals: 2 }),
    markupCost: num('Cost of the markup'),
    feeCost: num('Cost of the fees'),
    allIn: f.number({ label: 'All-in exchange rate' }),
  },
  compute: ({ paid, mid, offered, sendFee, receiveFee }) => {
    check(sendFee < paid, 'The sending fee must be less than the amount you pay.', 'sendFee');
    check(
      offered < mid * 2 && offered > mid / 2,
      'These rates are far apart. Check that both are quoted in the same direction.',
      'offered',
    );
    const converted = paid - sendFee;
    const received = converted * offered - receiveFee;
    check(received > 0, 'The receiving fee swallows the whole transfer.', 'receiveFee');
    const fair = paid * mid;
    const cost = paid - received / mid;
    return {
      cost,
      costShare: (cost / paid) * 100,
      received,
      fair,
      shortfall: fair - received,
      markup: (1 - offered / mid) * 100,
      markupCost: converted * (1 - offered / mid),
      feeCost: sendFee + receiveFee / mid,
      allIn: received / paid,
    };
  },
  examples: [
    {
      title: 'Dollars to euros',
      inputs: { paid: 1000, mid: 0.92, offered: 0.9016, sendFee: 5 },
      outputs: {
        received: 897.092,
        fair: 920,
        cost: 24.9,
        costShare: 2.49,
        markup: 2,
        markupCost: 19.9,
        feeCost: 5,
      },
    },
    {
      title: 'No-fee airport kiosk',
      inputs: { paid: 500, mid: 150, offered: 135 },
      outputs: { received: 67500, cost: 50, markup: 10, allIn: 135 },
    },
    {
      title: 'Fee on arrival only',
      inputs: { paid: 2000, mid: 1.25, offered: 1.25, receiveFee: 25 },
      outputs: { received: 2475, cost: 20, costShare: 1, markupCost: 0 },
    },
  ],
  refusals: [{ inputs: { paid: 100, mid: 150, offered: 0.0067 }, message: 'same direction' }],
});
