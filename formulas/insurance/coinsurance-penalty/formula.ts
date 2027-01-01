import { defineFormula, f } from 'formulast';
import { amount, extra, money, POLICY, pct, positive, RATEMAKING, text } from '../_shared/fields';

export default defineFormula({
  title: 'Coinsurance penalty',
  summary:
    'Works out a property claim payment when the cover carried is below the share the policy requires.',
  about:
    'Commercial and home property policies often require cover of at least a set share of the property’s value, commonly 80%. If you carry less, the insurer pays the same fraction of each partial loss. The penalty is the gap between that payment and what the same limit would have paid without the clause. Most commercial forms apply the coinsurance fraction first and subtract the deductible second; some forms reverse the order. The payment never exceeds the limit.',
  tags: [
    'coinsurance clause',
    'insurance to value',
    'underinsurance',
    'average clause',
    '80 percent rule',
    'am i underinsured',
    'did over should',
    'property insurance claim',
    'coinsurance formula',
  ],
  equation:
    'required = value × coinsurance %\nfraction = min(1, carried ÷ required)\npayment = min(limit, max(0, loss × fraction − deductible))\npenalty = payment without the clause − payment',
  sources: [RATEMAKING],
  caution: POLICY,
  inputs: {
    value: positive('Property value at time of loss'),
    required: f.percent({ label: 'Coinsurance requirement', min: 1, max: 100, default: 80 }),
    carried: positive('Insurance carried'),
    loss: amount('Amount of loss'),
    deductible: extra('Deductible'),
    order: f.choice({
      label: 'Deductible applied',
      default: 'after',
      advanced: true,
      options: {
        after: 'After the coinsurance fraction',
        before: 'Before the coinsurance fraction',
      },
    }),
  },
  outputs: {
    payment: money('Insurer pays'),
    penalty: money('Coinsurance penalty'),
    status: text('Status'),
    needed: money('Insurance required'),
    shortfall: money('Shortfall in cover'),
    fraction: pct('Share of loss covered'),
    insured: pct('Insurance to value'),
    retained: money('Loss you bear'),
  },
  compute: ({ value, required, carried, loss, deductible, order }) => {
    const needed = (value * required) / 100;
    const k = Math.min(1, carried / needed);
    const pay = (r: number) =>
      Math.min(
        carried,
        Math.max(0, order === 'after' ? loss * r - deductible : (loss - deductible) * r),
      );
    const payment = pay(k);
    return {
      payment,
      penalty: pay(1) - payment,
      status: k < 1 ? 'Underinsured' : 'Requirement met',
      needed,
      shortfall: Math.max(0, needed - carried),
      fraction: k * 100,
      insured: (carried / value) * 100,
      retained: loss - payment,
    };
  },
  examples: [
    {
      title: 'Underinsured building',
      inputs: { value: 1000000, carried: 600000, loss: 100000, deductible: 5000 },
      outputs: {
        needed: 800000,
        fraction: 75,
        payment: 70000,
        penalty: 25000,
        retained: 30000,
        shortfall: 200000,
      },
    },
    {
      title: 'Textbook case, loss below the limit',
      inputs: { value: 500000, carried: 300000, loss: 200000 },
      outputs: { payment: 150000, penalty: 50000 },
    },
    {
      title: 'Textbook case, loss above the limit',
      inputs: { value: 500000, carried: 300000, loss: 350000 },
      outputs: { payment: 262500, penalty: 37500 },
    },
    {
      title: 'Deductible taken first',
      inputs: { value: 1000000, carried: 600000, loss: 100000, deductible: 5000, order: 'before' },
      outputs: { payment: 71250, penalty: 23750 },
    },
    {
      title: 'Requirement met',
      inputs: { value: 400000, required: 90, carried: 360000, loss: 50000, deductible: 1000 },
      outputs: { payment: 49000, penalty: 0, status: 'Requirement met' },
    },
  ],
});
