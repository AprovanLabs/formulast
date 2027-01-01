import { check, defineFormula, f } from 'formulast';
import { measure, result, units } from '../_shared/common';

export default defineFormula({
  title: 'Feed conversion',
  summary:
    'Finds average daily gain, feed conversion ratio, and cost of gain for a group of animals.',
  about:
    'Summarizes a feeding period from starting and ending weights and the feed used. The feed conversion ratio is the weight of feed per unit of weight gained, so lower is better. Compare ratios only on the same basis, since dry matter figures run lower than as-fed ones. Cost of gain adds yardage and other non-feed costs to the feed bill. If animals left the group partway through, use the weights and feed of those that stayed, or adjust the days on feed.',
  tags: [
    'feed conversion ratio',
    'fcr',
    'average daily gain',
    'adg',
    'cost of gain',
    'feed efficiency',
    'feed',
    'livestock',
  ],
  equation:
    'ADG = (end weight − start weight) ÷ days\nFCR = feed ÷ total gain\ncost of gain = (feed cost + other cost) ÷ total gain',
  inputs: {
    units: units(),
    head: f.integer({ label: 'Number of animals', unit: 'head', min: 1, max: 1e7, default: 1 }),
    start: measure('lb', 'kg', { label: 'Average starting weight', min: 0.01, max: 5000 }),
    end: measure('lb', 'kg', { label: 'Average ending weight', min: 0.01, max: 5000 }),
    days: f.number({ label: 'Days on feed', unit: 'days', min: 1, max: 1500 }),
    feed: measure('lb', 'kg', { label: 'Total feed for the group', min: 0.01, max: 1e10 }),
    feedBill: f.optional(f.money({ label: 'Total feed cost', min: 0, max: 1e10 })),
    other: f.money({
      label: 'Other costs for the period',
      min: 0,
      max: 1e10,
      default: 0,
      advanced: true,
      help: 'Yardage, labor, and other non-feed costs for the whole group.',
    }),
  },
  outputs: {
    fcr: f.number({ label: 'Feed conversion ratio', decimals: 2, help: 'Feed per unit of gain.' }),
    adg: result('Average daily gain', 'lb/day', 'kg/day', 2),
    gain: result('Gain per animal', 'lb', 'kg', 1),
    totalGain: result('Total gain', 'lb', 'kg', 0),
    intake: result('Feed per animal per day', 'lb/day', 'kg/day', 2),
    efficiency: f.number({ label: 'Gain per unit of feed', decimals: 3 }),
    feedCost: f.optional(f.money({ label: 'Feed cost per unit of gain' })),
    costOfGain: f.optional(f.money({ label: 'Total cost per unit of gain' })),
    costPerDay: f.optional(f.money({ label: 'Cost per animal per day' })),
  },
  compute: (i) => {
    check(
      i.end > i.start,
      'The ending weight must be above the starting weight to measure gain.',
      'end',
    );
    const gain = i.end - i.start;
    const totalGain = gain * i.head;
    const bill = i.feedBill;
    const all = bill === null ? null : bill + i.other;
    return {
      fcr: i.feed / totalGain,
      adg: gain / i.days,
      gain,
      totalGain,
      intake: i.feed / i.head / i.days,
      efficiency: totalGain / i.feed,
      feedCost: bill === null ? null : bill / totalGain,
      costOfGain: all === null ? null : all / totalGain,
      costPerDay: all === null ? null : all / i.head / i.days,
    };
  },
  examples: [
    {
      title: 'Pen of finishing steers',
      inputs: {
        head: 100,
        start: 800,
        end: 1400,
        days: 180,
        feed: 390000,
        feedBill: 50700,
        other: 8100,
      },
      outputs: {
        fcr: 6.5,
        adg: 3.333333333,
        gain: 600,
        totalGain: 60000,
        intake: 21.66666667,
        efficiency: 0.1538461538,
        feedCost: 0.845,
        costOfGain: 0.98,
        costPerDay: 3.266666667,
      },
    },
    {
      title: 'One show pig',
      inputs: { start: 60, end: 270, days: 110, feed: 630 },
      outputs: {
        fcr: 3,
        adg: 1.909090909,
        gain: 210,
        totalGain: 210,
        intake: 5.727272727,
        efficiency: 0.3333333333,
      },
    },
    {
      title: 'Broilers in kilograms',
      inputs: {
        units: 'metric',
        head: 1000,
        start: 0.04,
        end: 2.54,
        days: 42,
        feed: 4000,
        feedBill: 1800,
      },
      outputs: {
        fcr: 1.6,
        adg: 0.05952380952,
        gain: 2.5,
        totalGain: 2500,
        intake: 0.09523809524,
        efficiency: 0.625,
        feedCost: 0.72,
        costOfGain: 0.72,
        costPerDay: 0.04285714286,
      },
    },
  ],
  refusals: [
    { inputs: { start: 500, end: 480, days: 30, feed: 400 }, message: 'above the starting' },
  ],
});
