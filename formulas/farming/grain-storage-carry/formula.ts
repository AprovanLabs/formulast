import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Grain storage carry',
  summary:
    'Checks whether holding grain for a later sale pays after interest, storage, drying, and shrink.',
  about:
    'Compares selling now with storing and selling later. Interest is charged on the money you give up by waiting, whether that is a loan you keep paying or a return you forgo. Count only costs that storing adds: extra drying to reach safe storage moisture, handling, aeration, or an elevator’s monthly fee. Ownership costs of a bin you already have apply either way. Shrink is the share of quantity lost in storage. All figures are per unit stored, usually a bushel, and work for tonnes too. The later price is a guess unless you have locked it in.',
  tags: [
    'grain storage',
    'cost of carry',
    'carry charge',
    'should i store my grain',
    'grain marketing',
    'farm economics',
    'grain',
  ],
  equation:
    'interest = price now × rate × months ÷ 12\ncash cost = interest + storage + drying\nbreak-even price = (price now + cash cost) ÷ (1 − shrink)\nnet gain = later price × (1 − shrink) − cash cost − price now',
  sources: [
    {
      title: 'K-State MF-2474: Economics of On-Farm Storage',
      url: 'https://bookstore.ksre.ksu.edu/pubs/economics-of-on-farm-storage_MF2474.pdf',
    },
    {
      title: 'University of Kentucky: Interest Rates and Grain Storage',
      url: 'https://agecon.mgcafe.uky.edu/sites/agecon.ca.uky.edu/files/Interest%20Rates%20and%20Grain%20Storage.pdf',
    },
  ],
  inputs: {
    now: f.money({ label: 'Price now per unit', min: 0.01, max: 100000 }),
    later: f.money({ label: 'Expected later price per unit', min: 0, max: 100000 }),
    months: f.number({ label: 'Months in storage', unit: 'months', min: 0.5, max: 60 }),
    rate: f.percent({ label: 'Annual interest rate', min: 0, max: 50, default: 7 }),
    monthly: f.money({
      label: 'Storage cost per unit per month',
      min: 0,
      max: 10000,
      default: 0,
      step: 0.01,
    }),
    oneTime: f.money({
      label: 'One-time storage cost per unit',
      min: 0,
      max: 10000,
      default: 0,
      step: 0.01,
      help: 'Handling in and out, or an elevator’s minimum charge.',
    }),
    drying: f.money({
      label: 'Extra drying cost per unit',
      min: 0,
      max: 10000,
      default: 0,
      step: 0.01,
    }),
    shrink: f.percent({
      label: 'Quantity lost in storage',
      min: 0,
      max: 50,
      default: 0,
      step: 0.1,
    }),
    quantity: f.optional(
      f.number({
        label: 'Quantity stored',
        min: 1,
        max: 1e9,
        help: 'Optional. Gives the total gain or loss.',
      }),
    ),
  },
  outputs: {
    net: f.money({ label: 'Net gain per unit from storing' }),
    verdict: f.text({ label: 'Verdict' }),
    totalNet: f.optional(f.money({ label: 'Total net gain' })),
    breakEven: f.money({ label: 'Break-even later price' }),
    carry: f.money({ label: 'Price rise needed', help: 'The full cost of carry per unit.' }),
    perMonth: f.money({ label: 'Cost of carry per month' }),
    interest: f.money({ label: 'Interest per unit' }),
    storage: f.money({ label: 'Storage cost per unit' }),
    shrinkCost: f.money({ label: 'Value lost to shrink per unit' }),
  },
  compute: (i) => {
    const interest = (i.now * i.rate * i.months) / 1200;
    const storage = i.oneTime + i.monthly * i.months;
    const cash = interest + storage + i.drying;
    const keep = 1 - i.shrink / 100;
    const breakEven = (i.now + cash) / keep;
    const net = i.later * keep - cash - i.now;
    const carry = breakEven - i.now;
    return {
      net,
      verdict:
        Math.abs(net) < 0.005
          ? 'Storing and selling now come out about even.'
          : net > 0
            ? 'Storing pays at this later price.'
            : 'Selling now pays more.',
      totalNet: i.quantity === null ? null : net * i.quantity,
      breakEven,
      carry,
      perMonth: carry / i.months,
      interest,
      storage,
      shrinkCost: i.later * (1 - keep),
    };
  },
  examples: [
    {
      title: 'Corn held six months on the farm',
      inputs: {
        now: 4.2,
        later: 4.65,
        months: 6,
        rate: 7.5,
        monthly: 0.01,
        oneTime: 0.08,
        drying: 0.06,
        shrink: 1.5,
        quantity: 50000,
      },
      outputs: {
        net: 0.02275,
        breakEven: 4.626903553,
        carry: 0.4269035533,
        interest: 0.1575,
        storage: 0.14,
        shrinkCost: 0.06975,
        perMonth: 0.07115059222,
        totalNet: 1137.5,
      },
    },
    {
      title: 'Interest alone for five months',
      inputs: { now: 5, later: 5.3, months: 5, rate: 10 },
      outputs: { interest: 0.208 },
      tolerance: 0.0005,
    },
    {
      title: 'Wheat in commercial storage',
      inputs: { now: 3.41, later: 3.7, months: 6, rate: 6.56, monthly: 0.04, oneTime: 0.1 },
      outputs: {
        net: -0.161848,
        breakEven: 3.861848,
        carry: 0.451848,
        interest: 0.111848,
        storage: 0.34,
        shrinkCost: 0,
        perMonth: 0.075308,
        verdict: 'Selling now pays more.',
      },
    },
  ],
});
