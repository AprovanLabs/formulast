import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Stacked discounts',
  summary:
    'Applies several discounts one after another and shows the final price and true total discount.',
  about:
    'Stacked percentage discounts multiply. Taking 20% off and then another 10% off removes 28% in total, because the second discount applies to the already reduced price. A fixed coupon can come off before or after the percentages, which changes the result. Tax is added last.',
  tags: [
    'discount',
    'sale price',
    'percent off',
    'coupon',
    'double discount',
    'shopping',
    'percentage',
    'how much is it after discount',
  ],
  equation:
    'price = original × (1 − d₁) × (1 − d₂) × …\ntotal discount % = (1 − price ÷ original) × 100',
  inputs: {
    original: f.money({ label: 'Original price', min: 0.01, max: 1e9 }),
    discounts: f.list({
      label: 'Discounts in order',
      of: f.percent({ label: 'Discount', min: 0, max: 100 }),
      min: 1,
      max: 10,
      help: 'Percentages separated by commas, such as 20, 10.',
    }),
    coupon: f.money({ label: 'Fixed coupon', min: 0, max: 1e9, default: 0 }),
    couponFirst: f.boolean({ label: 'Take the coupon off first', default: false, advanced: true }),
    taxRate: f.percent({ label: 'Sales tax', min: 0, max: 100, default: 0, advanced: true }),
  },
  outputs: {
    final: f.money({ label: 'You pay' }),
    saved: f.money({ label: 'You save' }),
    effective: f.percent({ label: 'Total discount', decimals: 2 }),
    tax: f.money({ label: 'Tax' }),
    steps: f.table({
      label: 'Step by step',
      columns: {
        step: f.text({ label: 'Step' }),
        off: f.money({ label: 'Taken off' }),
        after: f.money({ label: 'Price after' }),
      },
    }),
  },
  compute: ({ original, discounts, coupon, couponFirst, taxRate }) => {
    let now = original;
    const steps: { step: string; off: number; after: number }[] = [];
    const take = (step: string, off: number) => {
      const cut = Math.min(now, off);
      now -= cut;
      steps.push({ step, off: cut, after: now });
    };
    if (coupon > 0 && couponFirst) take('Coupon', coupon);
    for (const d of discounts) take(`${d}% off`, (now * d) / 100);
    if (coupon > 0 && !couponFirst) take('Coupon', coupon);
    const tax = (now * taxRate) / 100;
    return {
      final: now + tax,
      saved: original - now,
      effective: (1 - now / original) * 100,
      tax,
      steps,
    };
  },
  examples: [
    {
      title: 'Extra 10% off a 25% sale',
      inputs: { original: 80, discounts: [25, 10] },
      outputs: {
        final: 54,
        saved: 26,
        effective: 32.5,
        steps: [{ after: 60 }, { off: 6, after: 54 }],
      },
    },
    {
      title: 'Coupon after the discount',
      inputs: { original: 100, discounts: [20], coupon: 10 },
      outputs: { final: 70 },
    },
    {
      title: 'Coupon before the discount',
      inputs: { original: 100, discounts: [20], coupon: 10, couponFirst: true },
      outputs: { final: 72 },
    },
    {
      title: 'With sales tax',
      inputs: { original: 200, discounts: [50], taxRate: 8 },
      outputs: { final: 108, tax: 8, saved: 100 },
    },
    {
      title: 'Coupon larger than the price',
      inputs: { original: 15, discounts: [10], coupon: 50 },
      outputs: { final: 0, effective: 100 },
    },
  ],
});
