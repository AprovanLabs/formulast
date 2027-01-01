import { defineFormula, f } from 'formulast';
import { amount, annuity, dollars, extra, growth, money, rate } from '../_shared/money';

export default defineFormula({
  title: 'Lease vs buy',
  summary: 'Compares the present cost of leasing an asset with buying it and reselling it later.',
  about:
    'Use this for equipment, furniture, electronics, or any asset you could rent or own. Both options are priced over the same period in today’s money. Leasing costs an upfront fee plus monthly payments made at the start of each month. Buying costs the price now plus upkeep the owner bears, less what the asset resells for at the end. The discount rate is the return your cash could earn elsewhere. Taxes and financing are left out.',
  tags: [
    'lease vs buy',
    'rent or buy',
    'leasing',
    'equipment lease',
    'present value',
    'cost comparison',
    'rental',
    'is it cheaper to lease or buy',
  ],
  equation:
    'lease cost = upfront + payment × (1 − (1 + r)^−n) ÷ r × (1 + r)\nbuy cost = price + upkeep × (1 − (1 + r)^−n) ÷ r − resale × (1 + r)^−n\nr = annual discount rate ÷ 12',
  inputs: {
    price: amount('Purchase price'),
    resale: extra('Resale value at the end'),
    lease: amount('Monthly lease payment'),
    months: f.integer({ label: 'Period of use', unit: 'months', min: 1, max: 600 }),
    upfront: extra('Upfront lease fees'),
    upkeep: extra('Extra monthly cost of owning', {
      help: 'Maintenance or insurance the lease would cover.',
    }),
    discount: rate('Annual discount rate', { max: 50, default: 5 }),
  },
  outputs: {
    verdict: f.text({ label: 'Cheaper option' }),
    difference: money('Savings in today’s money'),
    leaseCost: money('Present cost of leasing'),
    buyCost: money('Present cost of buying'),
    breakEven: money('Break-even lease payment', 'Leasing wins below this monthly payment.'),
    leaseCash: money('Cash paid to lease'),
    buyCash: money('Net cash paid to buy'),
  },
  compute: ({ price, resale, lease, months, upfront, upkeep, discount }) => {
    const r = discount / 1200;
    const a = annuity(r, months);
    const due = a * (1 + r);
    const leaseCost = upfront + lease * due;
    const buyCost = price + upkeep * a - resale * (1 + growth(r, -months));
    const difference = Math.abs(leaseCost - buyCost);
    return {
      verdict:
        difference < 0.005
          ? 'Both cost the same'
          : `${buyCost < leaseCost ? 'Buying' : 'Leasing'} saves ${dollars(difference)}`,
      difference,
      leaseCost,
      buyCost,
      breakEven: Math.max(0, (buyCost - upfront) / due),
      leaseCash: upfront + lease * months,
      buyCash: price + upkeep * months - resale,
    };
  },
  examples: [
    {
      title: 'Office equipment for three years',
      inputs: { price: 12000, resale: 4000, lease: 320, months: 36, upfront: 500, upkeep: 40 },
      outputs: {
        leaseCost: 11221.512,
        buyCost: 9890.7231,
        breakEven: 280.2806,
        leaseCash: 12020,
        buyCash: 9440,
      },
      tolerance: 0.001,
    },
    {
      title: 'Short use, no discounting',
      inputs: { price: 3000, resale: 1500, lease: 150, months: 6, discount: 0 },
      outputs: { verdict: 'Leasing saves $600.00', difference: 600, breakEven: 250 },
    },
    {
      title: 'Even',
      inputs: { price: 1200, lease: 100, months: 12, discount: 0 },
      outputs: { verdict: 'Both cost the same' },
    },
  ],
});
