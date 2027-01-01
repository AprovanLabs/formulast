import { defineFormula, f } from 'formulast';
import { ceil, measure, result, units } from '../_shared/common';

export default defineFormula({
  title: 'Hay needs',
  summary: 'Works out the tons and bales of hay needed to feed a herd through winter.',
  about:
    'Starts from the dry matter each animal eats, converts that to hay as weighed, and adds enough to cover what is lost in storage and feeding. Beef cattle usually eat 2 to 2.5% of their body weight in dry matter daily, and horses about 2%. Cured hay is around 85 to 90% dry matter. Losses run near 5 to 10% for hay kept under a roof and fed in a ring, and can pass 30% when bales sit outside and are fed on the ground. Weigh a few bales, since guessing high leaves you short.',
  tags: [
    'hay',
    'bales',
    'winter feed',
    'how much hay do i need',
    'how many bales',
    'livestock',
    'forage',
    'cattle',
  ],
  equation:
    'dry matter per day = head × weight × intake\nhay per day = dry matter ÷ dry matter share ÷ (1 − loss)\nbales = hay per day × days ÷ bale weight',
  sources: [
    {
      title: 'UGA Extension: Calculating Winter Forage Needs for Livestock',
      url: 'https://site.extension.uga.edu/lincoln/calculating-winter-forage-needs-for-livestock/',
    },
  ],
  inputs: {
    units: units(),
    head: f.integer({ label: 'Number of animals', unit: 'head', min: 1, max: 100000 }),
    weight: measure('lb', 'kg', { label: 'Average animal weight', min: 20, max: 4000 }),
    days: f.number({ label: 'Feeding period', unit: 'days', min: 1, max: 730 }),
    intake: f.percent({
      label: 'Daily dry matter intake',
      min: 0.2,
      max: 6,
      default: 2.5,
      step: 0.1,
      help: 'As a share of body weight. Lower it if hay is only part of the diet.',
    }),
    bale: measure(
      'lb',
      'kg',
      { label: 'Bale weight', min: 10, max: 3000, default: 1000 },
      { default: 400 },
    ),
    dry: f.percent({ label: 'Dry matter in the hay', min: 30, max: 100, default: 88 }),
    loss: f.percent({
      label: 'Storage and feeding loss',
      min: 0,
      max: 60,
      default: 15,
      help: 'Share of the hay you put up that never gets eaten.',
    }),
    price: f.optional(f.money({ label: 'Price per bale', min: 0, max: 10000 })),
  },
  outputs: {
    tons: result('Hay needed', 'tons', 't', 1),
    bales: f.integer({ label: 'Bales needed' }),
    perDay: result('Hay to put out per day', 'lb/day', 'kg/day', 0),
    daysPerBale: f.number({ label: 'Days one bale lasts', unit: 'days', decimals: 1 }),
    dryMatter: result('Dry matter eaten', 'lb', 'kg', 0),
    cost: f.optional(f.money({ label: 'Cost of hay' })),
  },
  compute: (i) => {
    const daily = (i.head * i.weight * i.intake) / 100;
    const perDay = daily / (i.dry / 100) / (1 - i.loss / 100);
    const total = perDay * i.days;
    const bales = ceil(total / i.bale);
    return {
      tons: total / (i.units === 'us' ? 2000 : 1000),
      bales,
      perDay,
      daysPerBale: i.bale / perDay,
      dryMatter: daily * i.days,
      cost: i.price === null ? null : bales * i.price,
    };
  },
  examples: [
    {
      title: 'Beef herd through winter',
      inputs: { head: 40, weight: 1300, days: 120, bale: 1200, price: 75 },
      outputs: {
        tons: 104.2780749,
        bales: 174,
        dryMatter: 156000,
        perDay: 1737.967914,
        daysPerBale: 0.6904615385,
        cost: 13050,
      },
    },
    {
      title: '100 cows for 150 days',
      inputs: { head: 100, weight: 1300, days: 150, loss: 0 },
      outputs: { dryMatter: 487500, bales: 554 },
    },
    {
      title: 'Two horses on small squares',
      inputs: { head: 2, weight: 1100, days: 90, intake: 2, bale: 50, dry: 90, loss: 10 },
      outputs: {
        tons: 2.444444444,
        bales: 98,
        dryMatter: 3960,
        perDay: 54.32098765,
        daysPerBale: 0.9204545455,
      },
    },
    {
      title: 'Ewes in metric units',
      inputs: { units: 'metric', head: 80, weight: 70, days: 100, intake: 3 },
      outputs: {
        tons: 22.45989305,
        bales: 57,
        dryMatter: 16800,
        perDay: 224.5989305,
        daysPerBale: 1.780952381,
      },
    },
  ],
});
