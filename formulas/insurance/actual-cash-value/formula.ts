import { defineFormula, f } from 'formulast';
import { extra, money, need, POLICY, pct, positive, text } from '../_shared/fields';

export default defineFormula({
  title: 'Actual cash value',
  summary:
    'Estimates the depreciated value of damaged property and compares it with replacement cost.',
  about:
    'Actual cash value is usually the cost to replace an item today less depreciation for its age and wear. Depreciation here runs in a straight line over the useful life, or you can enter the adjuster’s percentage. Many insurers cap depreciation, and some apply it only to materials. On a replacement cost policy the withheld depreciation is often paid after repairs are done. The deductible comes off once, and the policy limit caps the payment.',
  tags: [
    'acv',
    'replacement cost value',
    'rcv',
    'recoverable depreciation',
    'depreciation',
    'insurance claim',
    'roof depreciation',
    'what will insurance pay',
  ],
  equation:
    'depreciation % = min(age ÷ useful life, cap)\ndepreciation = replacement cost × depreciable share × depreciation %\nACV = replacement cost − depreciation\npayment = min(max(ACV − deductible, 0), limit)',
  sources: [
    {
      title: 'NAIC, A Consumer’s Guide to Home Insurance',
      url: 'https://content.naic.org/sites/default/files/publication-hoi-pp-consumer-homeowners.pdf',
    },
  ],
  caution: POLICY,
  inputs: {
    cost: positive('Replacement cost'),
    method: f.choice({
      label: 'Depreciation from',
      default: 'age',
      options: { age: 'Age and useful life', given: 'A known percentage' },
    }),
    age: f.optional(
      f.number({
        label: 'Age',
        unit: 'years',
        min: 0,
        max: 200,
        when: { method: 'age' },
      }),
    ),
    life: f.optional(
      f.number({
        label: 'Useful life',
        unit: 'years',
        min: 0.5,
        max: 200,
        when: { method: 'age' },
      }),
    ),
    given: f.optional(
      f.percent({
        label: 'Depreciation',
        min: 0,
        max: 100,
        when: { method: 'given' },
      }),
    ),
    deductible: extra('Deductible'),
    limit: f.optional(positive('Policy limit')),
    cap: f.percent({
      label: 'Maximum depreciation',
      min: 0,
      max: 100,
      default: 100,
      advanced: true,
      when: { method: 'age' },
    }),
    share: f.percent({
      label: 'Share of cost subject to depreciation',
      help: 'Lower this if labor is not depreciated.',
      min: 0,
      max: 100,
      default: 100,
      advanced: true,
    }),
  },
  outputs: {
    acv: money('Actual cash value'),
    depreciation: money('Depreciation'),
    rate: pct('Depreciation rate'),
    payment: money('Payment on actual cash value'),
    fullPayment: money('Payment on full replacement cost'),
    recoverable: money(
      'Recoverable depreciation',
      'Extra paid on a replacement cost policy once repairs are complete.',
    ),
    note: f.optional(text('Note')),
  },
  compute: (i) => {
    const d =
      (i.method === 'age'
        ? Math.min(
            (need(i.age, 'age', 'the age') / need(i.life, 'life', 'the useful life')) * 100,
            i.cap,
          )
        : need(i.given, 'given', 'the depreciation percentage')) / 100;
    const depreciation = i.cost * (i.share / 100) * d;
    const acv = i.cost - depreciation;
    const pay = (v: number) =>
      Math.min(Math.max(v - i.deductible, 0), i.limit ?? Number.POSITIVE_INFINITY);
    const payment = pay(acv);
    const fullPayment = pay(i.cost);
    return {
      acv,
      depreciation,
      rate: d * 100,
      payment,
      fullPayment,
      recoverable: fullPayment - payment,
      note:
        acv <= i.deductible
          ? 'The deductible absorbs the whole cash value.'
          : i.limit !== null && i.cost - i.deductible > i.limit
            ? 'The policy limit caps the payment.'
            : null,
    };
  },
  examples: [
    {
      title: 'Ten-year-old roof',
      inputs: { cost: 20000, age: 10, life: 25, deductible: 1000 },
      outputs: {
        acv: 12000,
        depreciation: 8000,
        rate: 40,
        payment: 11000,
        fullPayment: 19000,
        recoverable: 8000,
      },
    },
    {
      title: 'Known depreciation on materials only',
      inputs: { cost: 10000, method: 'given', given: 50, share: 60, deductible: 500 },
      outputs: { acv: 7000, payment: 6500 },
    },
    {
      title: 'Capped depreciation and a limit',
      inputs: { cost: 5000, age: 12, life: 10, cap: 80, limit: 3000 },
      outputs: { acv: 1000, payment: 1000, fullPayment: 3000, recoverable: 2000 },
    },
    {
      title: 'Below the deductible',
      inputs: { cost: 1000, age: 8, life: 10, deductible: 500 },
      outputs: { payment: 0, fullPayment: 500, recoverable: 500 },
    },
  ],
  refusals: [{ inputs: { cost: 2000, age: 4 }, message: 'useful life' }],
});
