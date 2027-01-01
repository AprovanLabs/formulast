import { check, defineFormula, f } from 'formulast';
import { amount, money, positive, text } from '../_shared/fields';

export default defineFormula({
  title: 'Deductible comparison',
  summary: 'Compares the expected yearly cost of two deductible and premium options.',
  about:
    'A higher deductible lowers the premium but leaves you paying more of each claim. Expected cost is the premium plus what you pay toward claims in an average year. Every claim is assumed to be the size you enter, and the deductible applies to each claim. The break-even claim rate is where both options cost the same. The comparison ignores premium surcharges after a claim and whether you could pay the higher deductible at short notice.',
  tags: [
    'higher deductible',
    'deductible break even',
    'insurance excess',
    'is a high deductible worth it',
    'premium savings',
    'car insurance deductible',
    'expected cost',
  ],
  equation:
    'expected cost = premium + claims per year × min(claim, deductible)\nbreak-even claims per year = premium saved ÷ extra paid per claim\nyears to save the difference = extra paid per claim ÷ premium saved',
  caution:
    'An average over many years. One bad year can cost far more, so keep enough cash to cover the deductible you choose.',
  inputs: {
    lowDeductible: amount('Lower deductible'),
    lowPremium: amount('Yearly premium with lower deductible'),
    highDeductible: positive('Higher deductible'),
    highPremium: amount('Yearly premium with higher deductible'),
    claim: positive('Typical claim size'),
    claims: f.number({
      label: 'Expected claims per year',
      help: 'One claim every ten years is 0.1.',
      min: 0,
      max: 100,
      step: 0.05,
    }),
  },
  outputs: {
    choice: text('Cheaper on average'),
    saving: money('Expected yearly saving'),
    lowCost: money('Expected cost, lower deductible'),
    highCost: money('Expected cost, higher deductible'),
    premiumSaved: money('Premium saved per year'),
    extraRisk: money('Extra paid per claim'),
    breakEven: f.optional(f.number({ label: 'Break-even claims per year', decimals: 3 })),
    every: f.optional(
      f.number({ label: 'Break-even: one claim every', unit: 'years', decimals: 1 }),
    ),
    table: f.table({
      label: 'Cost by number of claims',
      columns: {
        count: f.integer({ label: 'Claims in the year' }),
        low: money('Lower deductible'),
        high: money('Higher deductible'),
      },
    }),
  },
  compute: (i) => {
    check(
      i.highDeductible > i.lowDeductible,
      'The higher deductible must exceed the lower one.',
      'highDeductible',
    );
    const lo = Math.min(i.claim, i.lowDeductible);
    const hi = Math.min(i.claim, i.highDeductible);
    const lowCost = i.lowPremium + i.claims * lo;
    const highCost = i.highPremium + i.claims * hi;
    const saved = i.lowPremium - i.highPremium;
    const risk = hi - lo;
    const be = saved > 0 && risk > 0 ? saved / risk : null;
    const diff = lowCost - highCost;
    return {
      choice:
        Math.abs(diff) < 0.005
          ? 'Both cost the same'
          : diff > 0
            ? 'Higher deductible'
            : 'Lower deductible',
      saving: Math.abs(diff),
      lowCost,
      highCost,
      premiumSaved: saved,
      extraRisk: risk,
      breakEven: be,
      every: be === null ? null : 1 / be,
      table: [0, 1, 2, 3].map((count) => ({
        count,
        low: i.lowPremium + count * lo,
        high: i.highPremium + count * hi,
      })),
    };
  },
  examples: [
    {
      title: '$500 or $1,000 on car insurance',
      inputs: {
        lowDeductible: 500,
        lowPremium: 1500,
        highDeductible: 1000,
        highPremium: 1350,
        claim: 4000,
        claims: 0.1,
      },
      outputs: {
        choice: 'Higher deductible',
        lowCost: 1550,
        highCost: 1450,
        saving: 100,
        breakEven: 0.3,
        every: 3.3333,
      },
      tolerance: 0.001,
    },
    {
      title: 'Frequent claims favor the lower one',
      inputs: {
        lowDeductible: 250,
        lowPremium: 900,
        highDeductible: 1000,
        highPremium: 800,
        claim: 2000,
        claims: 0.5,
      },
      outputs: { choice: 'Lower deductible', lowCost: 1025, highCost: 1300, saving: 275 },
    },
    {
      title: 'Claims smaller than the higher deductible',
      inputs: {
        lowDeductible: 500,
        lowPremium: 1000,
        highDeductible: 2000,
        highPremium: 900,
        claim: 1000,
        claims: 0.2,
      },
      outputs: { choice: 'Both cost the same', extraRisk: 500, breakEven: 0.2 },
    },
  ],
  refusals: [
    {
      inputs: {
        lowDeductible: 500,
        lowPremium: 1000,
        highDeductible: 500,
        highPremium: 900,
        claim: 1000,
        claims: 0.2,
      },
      message: 'must exceed',
    },
  ],
});
