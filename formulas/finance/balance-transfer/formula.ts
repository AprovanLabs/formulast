import { check, defineFormula, f } from 'formulast';
import { amount, clean, duration, extra, money, payment, rate } from '../_shared/money';
import { payDown } from '../_shared/payoff';

export default defineFormula({
  title: 'Balance transfer',
  summary:
    'Estimates what moving a card balance to a promotional offer saves after the transfer fee.',
  about:
    'A balance transfer moves card debt to a card with a low introductory rate, usually for a one-time fee. This pays the same fixed amount each month on both cards and compares the interest you would pay now with the fee plus any interest on the new card. The fee is added to the transferred balance, and whatever remains when the promotion ends accrues interest at the regular rate. Interest is charged monthly. New purchases, annual fees, and deferred-interest offers that backdate interest are outside this comparison.',
  tags: [
    'balance transfer',
    '0% apr',
    'credit card',
    'intro apr',
    'promotional rate',
    'transfer fee',
    'debt',
    'is a balance transfer worth it',
  ],
  equation:
    'fee = max(balance × fee rate, minimum fee)\npayment to clear in time = (balance + fee) × r ÷ (1 − (1 + r)^−n), with r and n for the promotion\nsavings = interest on current card − (fee + interest on new card)',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, What is a balance transfer fee?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-balance-transfer-fee-can-a-balance-transfer-fee-be-charged-on-a-zero-percent-interest-rate-offer-en-53/',
    },
    {
      title:
        'Consumer Financial Protection Bureau, What do I need to know about consolidating my credit card debt?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-do-i-need-to-know-if-im-thinking-about-consolidating-my-credit-card-debt-en-1861/',
    },
  ],
  caution:
    'An estimate for planning. A late payment can end the promotional rate early, and new purchases may accrue interest at once.',
  inputs: {
    balance: amount('Balance to transfer', { max: 1e8 }),
    currentRate: rate('Current card APR'),
    monthly: amount('Monthly payment', { max: 1e8 }),
    promoRate: rate('Promotional APR', { default: 0 }),
    promoMonths: f.integer({
      label: 'Length of promotion',
      unit: 'months',
      min: 1,
      max: 60,
      default: 18,
    }),
    feeRate: rate('Transfer fee', { max: 20, default: 3 }),
    laterRate: rate('APR after the promotion'),
    minFee: extra('Minimum transfer fee', {
      max: 1e6,
      advanced: true,
      help: 'Charged when it is more than the percentage fee.',
    }),
  },
  outputs: {
    saved: money('Savings from transferring', 'Negative when transferring costs more.'),
    clearPayment: money('Monthly payment to clear it in time'),
    left: money('Left when the promotion ends'),
    fee: money('Transfer fee'),
    laterInterest: money('Interest on the new card'),
    newCost: money('Total cost with transfer'),
    oldCost: money('Interest if you stay'),
    newTime: f.text({ label: 'Paid off with transfer' }),
    oldTime: f.text({ label: 'Paid off if you stay' }),
  },
  compute: (i) => {
    const fee = Math.max((i.balance * i.feeRate) / 100, i.minFee);
    const start = i.balance + fee;
    const now = i.currentRate / 1200;
    const promo = i.promoRate / 1200;
    const later = i.laterRate / 1200;
    const old = payDown(i.balance, i.monthly, () => now);
    const moved = payDown(start, i.monthly, (m) => (m < i.promoMonths ? promo : later));
    check(
      old.finished && moved.finished,
      'This payment takes more than 50 years to clear the balance. Try a larger payment.',
      'monthly',
    );
    const newCost = fee + moved.interest;
    return {
      saved: clean(old.interest - newCost, i.balance),
      clearPayment: payment(start, promo, i.promoMonths),
      left: moved.balances[i.promoMonths] ?? 0,
      fee,
      laterInterest: moved.interest,
      newCost,
      oldCost: old.interest,
      newTime: duration(moved.months),
      oldTime: duration(old.months),
    };
  },
  examples: [
    {
      title: '18 months at 0% with a 3% fee',
      inputs: { balance: 8000, currentRate: 24, monthly: 350, laterRate: 22 },
      outputs: {
        fee: 240,
        clearPayment: 457.778,
        left: 1940,
        laterInterest: 124.788,
        oldCost: 2797.906,
        saved: 2433.118,
        newTime: '2 years',
        oldTime: '2 years, 7 months',
      },
      tolerance: 0.005,
    },
    {
      title: '12 months at 2.99% with a 5% fee',
      inputs: {
        balance: 5000,
        currentRate: 25,
        monthly: 200,
        promoRate: 2.99,
        promoMonths: 12,
        feeRate: 5,
        laterRate: 25,
      },
      outputs: {
        clearPayment: 444.618,
        left: 2975.979,
        laterInterest: 749.169,
        oldCost: 2136.551,
        newTime: '2 years, 6 months',
        oldTime: '3 years',
      },
      tolerance: 0.005,
    },
    {
      title: 'Minimum fee on a small balance',
      inputs: {
        balance: 100,
        currentRate: 0,
        monthly: 50,
        promoMonths: 12,
        laterRate: 20,
        minFee: 5,
      },
      outputs: { fee: 5, saved: -5, left: 0, newTime: '3 months' },
    },
  ],
  refusals: [
    {
      inputs: { balance: 10000, currentRate: 24, monthly: 100, laterRate: 20 },
      message: 'more than 50 years',
    },
  ],
});
