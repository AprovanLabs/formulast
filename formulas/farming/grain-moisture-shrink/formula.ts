import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Grain moisture shrink',
  summary:
    'Finds how much grain is left after drying it to market moisture, including handling loss and drying cost.',
  about:
    'Drying removes water and leaves the dry matter, so the share of weight lost is larger than the number of moisture points removed. Use any unit for the amount, such as wet bushels, pounds, or tonnes, and the results come back in the same unit. On the farm, add a small handling loss to the water shrink. At an elevator, use the fixed shrink per point from the buyer’s schedule, which already includes handling. Drying cost is charged on the wet amount for each point removed.',
  tags: [
    'grain shrink',
    'grain drying',
    'moisture shrink',
    'shrink factor',
    'corn',
    'grain',
    'drying cost',
    'how much will my corn shrink',
  ],
  equation:
    'water shrink = (initial − final moisture) ÷ (100 − final moisture)\ntotal shrink = water shrink + handling loss\nor total shrink = shrink per point × points removed',
  sources: [
    {
      title:
        'National Corn Handbook NCH-61: Calculating Grain Weight Shrinkage in Corn Due to Mechanical Drying',
      url: 'https://www.extension.purdue.edu/extmedia/nch/nch-61.html',
    },
    {
      title: 'Iowa State Ag Decision Maker A2-32: Corn Drying and Shrink Comparison',
      url: 'https://www.extension.iastate.edu/agdm/crops/pdf/a2-32.pdf',
    },
  ],
  inputs: {
    wet: f.number({
      label: 'Wet amount',
      min: 0.01,
      max: 1e9,
      help: 'In bushels, pounds, kilograms, or tonnes. Results use the same unit.',
    }),
    initial: f.percent({ label: 'Initial moisture', min: 5, max: 50 }),
    target: f.percent({
      label: 'Final moisture',
      min: 5,
      max: 30,
      default: 15.5,
      help: 'Often 15 or 15.5% for corn and 13% for soybeans.',
    }),
    method: f.choice({
      label: 'Shrink method',
      default: 'water',
      options: { water: 'Water shrink plus handling loss', factor: 'Buyer’s shrink per point' },
    }),
    loss: f.percent({
      label: 'Handling loss',
      min: 0,
      max: 10,
      default: 0.5,
      when: { method: 'water' },
      help: 'Dry matter lost in handling, as a share of the wet weight.',
    }),
    factor: f.percent({
      label: 'Shrink per point',
      min: 0.5,
      max: 3,
      default: 1.4,
      step: 0.05,
      when: { method: 'factor' },
    }),
    rate: f.optional(
      f.number({
        label: 'Drying charge per unit per point',
        unit: 'USD',
        min: 0,
        max: 1000,
        step: 0.005,
        help: 'Optional. For example 0.05 for five cents per wet bushel per point.',
      }),
    ),
  },
  outputs: {
    dried: f.number({ label: 'Amount after drying', decimals: 1 }),
    lost: f.number({ label: 'Amount lost', decimals: 1 }),
    total: f.percent({ label: 'Total shrink', decimals: 2 }),
    water: f.percent({ label: 'Water shrink', decimals: 2 }),
    handling: f.percent({
      label: 'Handling shrink',
      decimals: 2,
      help: 'A negative value means the buyer’s factor is below the water actually removed.',
    }),
    points: f.number({ label: 'Moisture points removed', decimals: 1 }),
    cost: f.optional(f.money({ label: 'Drying cost' })),
  },
  compute: ({ wet, initial, target, method, loss, factor, rate }) => {
    check(initial > target, 'Initial moisture must be above final moisture.', 'initial');
    const points = initial - target;
    const water = (points / (100 - target)) * 100;
    const total = method === 'water' ? water + loss : factor * points;
    check(
      total < 100,
      'That shrink factor removes all of the grain. Check the factor and moistures.',
      'factor',
    );
    const lost = (wet * total) / 100;
    return {
      dried: wet - lost,
      lost,
      total,
      water,
      handling: total - water,
      points,
      cost: rate === null ? null : wet * points * rate,
    };
  },
  examples: [
    {
      title: 'Corn dried on the farm',
      inputs: { wet: 1000, initial: 25 },
      outputs: { dried: 882.6, total: 11.74, water: 11.24 },
      tolerance: 0.05,
    },
    {
      title: 'Elevator shrink of 1.3% per point',
      inputs: { wet: 1000, initial: 25, method: 'factor', factor: 1.3 },
      outputs: {
        dried: 876.5,
        lost: 123.5,
        total: 12.35,
        water: 11.24260355,
        handling: 1.10739645,
        points: 9.5,
      },
    },
    {
      title: 'Elevator drying with a charge',
      inputs: { wet: 1000, initial: 20.5, target: 15, method: 'factor', factor: 1.4, rate: 0.048 },
      outputs: { dried: 923, cost: 264 },
    },
    {
      title: 'Water only, soybeans',
      inputs: { wet: 500, initial: 17, target: 13, loss: 0 },
      outputs: {
        dried: 477.0114943,
        lost: 22.98850575,
        total: 4.597701149,
        water: 4.597701149,
        handling: 0,
        points: 4,
      },
    },
  ],
  refusals: [{ inputs: { wet: 100, initial: 14 }, message: 'above final' }],
});
