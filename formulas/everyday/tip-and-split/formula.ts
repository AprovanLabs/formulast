import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Tip and bill split',
  summary: 'Works out the tip on a bill and splits the total evenly among a group.',
  about:
    'Enter the bill, choose a tip, and say how many people are sharing. If the bill includes tax and you prefer to tip on the pre-tax amount, enter the tax too. Rounding each share up to a whole amount adds the extra to the tip. The table shows what other common tip rates would cost.',
  tags: [
    'tip',
    'gratuity',
    'split the bill',
    'restaurant',
    'check',
    'service charge',
    'per person',
    'how much should i tip',
  ],
  equation: 'tip = (bill − excluded tax) × tip %\neach pays = (bill + tip) ÷ people',
  inputs: {
    bill: f.money({ label: 'Bill total', min: 0.01, max: 1e7 }),
    tipPercent: f.percent({ label: 'Tip', min: 0, max: 100, default: 18 }),
    people: f.integer({ label: 'People splitting', min: 1, max: 1000, default: 1 }),
    roundUp: f.boolean({ label: 'Round each share up to a whole dollar', default: false }),
    tax: f.money({
      label: 'Tax included in the bill',
      min: 0,
      max: 1e7,
      default: 0,
      advanced: true,
      help: 'This part of the bill is left out when working out the tip.',
    }),
  },
  outputs: {
    perPerson: f.money({ label: 'Each person pays' }),
    tip: f.money({ label: 'Tip' }),
    total: f.money({ label: 'Total with tip' }),
    tipEach: f.money({ label: 'Tip per person' }),
    effectiveTip: f.percent({ label: 'Actual tip rate', decimals: 1 }),
    rates: f.table({
      label: 'Other tip rates',
      columns: {
        rate: f.percent({ label: 'Rate' }),
        tip: f.money({ label: 'Tip' }),
        total: f.money({ label: 'Total' }),
        each: f.money({ label: 'Each' }),
      },
    }),
  },
  headline: { people: { 1: 'tip' } },
  compute: ({ bill, tipPercent, people, roundUp, tax }) => {
    check(tax < bill, 'The tax must be less than the bill total.', 'tax');
    const base = bill - tax;
    const at = (rate: number) => {
      let total = bill + (base * rate) / 100;
      if (roundUp) total = Math.ceil(total / people - 1e-9) * people;
      return { rate, tip: total - bill, total, each: total / people };
    };
    const now = at(tipPercent);
    return {
      perPerson: now.each,
      tip: now.tip,
      total: now.total,
      tipEach: now.tip / people,
      effectiveTip: (now.tip / base) * 100,
      rates: [10, 15, 18, 20, 22, 25].map(at),
    };
  },
  examples: [
    {
      title: 'Dinner for four',
      inputs: { bill: 120, tipPercent: 20, people: 4 },
      outputs: { perPerson: 36, tip: 24, total: 144, tipEach: 6 },
    },
    {
      title: 'Tipping before tax',
      inputs: { bill: 108, tax: 8, tipPercent: 15 },
      outputs: { tip: 15, total: 123 },
    },
    {
      title: 'Rounded up',
      inputs: { bill: 50, tipPercent: 18, people: 4, roundUp: true },
      outputs: { perPerson: 15, total: 60, tip: 10, effectiveTip: 20 },
    },
  ],
  refusals: [{ inputs: { bill: 20, tax: 25 }, message: 'less than the bill' }],
});
