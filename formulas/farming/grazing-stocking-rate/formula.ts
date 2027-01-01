import { check, defineFormula, f } from 'formulast';
import { floor, KG_PER_LB, measure, need, result, units } from '../_shared/common';

export default defineFormula({
  title: 'Grazing stocking rate',
  summary:
    'Estimates how many animals a pasture can carry, or how many days it will feed a given herd.',
  about:
    'Balances the forage animals will actually eat against what the herd needs each day. Harvest efficiency is the share of total growth that ends up eaten, after leaving plants enough to recover and allowing for trampling and wildlife. It is often 25% under continuous grazing and up to about 40% with close rotation. Cattle typically eat 1.8 to 2.7% of their body weight in dry matter a day, more on better forage. Treat the answer as a starting plan and adjust as you watch the pasture. An animal unit month here is 780 lb (354 kg) of forage.',
  tags: [
    'stocking rate',
    'grazing',
    'pasture',
    'animal unit month',
    'rotational grazing',
    'how many cows per acre',
    'livestock',
    'forage',
  ],
  equation:
    'available forage = area × yield × harvest efficiency\ndaily need per head = weight × intake\nhead = available forage ÷ (daily need × days)\ndays = available forage ÷ (daily need × head)',
  sources: [
    {
      title: 'SDSU Extension: Grazing Calculator',
      url: 'https://extension.sdstate.edu/grazing-calculator',
    },
  ],
  inputs: {
    goal: f.choice({
      label: 'Find',
      default: 'head',
      options: { head: 'Number of animals', days: 'Days of grazing' },
    }),
    units: units(),
    area: measure('acres', 'ha', { label: 'Pasture area', min: 0.1, max: 1e6 }),
    forage: measure('lb/acre', 'kg/ha', {
      label: 'Forage production',
      min: 50,
      max: 40000,
      help: 'Total dry matter grown over the season.',
    }),
    efficiency: f.percent({ label: 'Harvest efficiency', min: 5, max: 90, default: 25 }),
    weight: measure('lb', 'kg', { label: 'Average animal weight', min: 20, max: 4000 }),
    intake: f.percent({
      label: 'Daily intake, share of body weight',
      min: 0.5,
      max: 6,
      default: 2.5,
      step: 0.1,
    }),
    days: f.optional(
      f.number({ label: 'Grazing period', unit: 'days', min: 1, max: 730, when: { goal: 'head' } }),
    ),
    head: f.optional(
      f.integer({ label: 'Herd size', unit: 'head', min: 1, max: 100000, when: { goal: 'days' } }),
    ),
  },
  headline: { goal: { days: 'daysOut' } },
  outputs: {
    headOut: f.optional(f.integer({ label: 'Animals supported', unit: 'head' })),
    daysOut: f.optional(f.number({ label: 'Grazing time', unit: 'days', decimals: 1 })),
    areaPerHead: result('Area per animal', 'acres', 'ha', 2),
    available: result('Forage available to eat', 'lb', 'kg', 0),
    perHead: result('Daily intake per animal', 'lb/day', 'kg/day', 1),
    aum: f.number({ label: 'Animal unit months', unit: 'AUM', decimals: 1 }),
  },
  compute: (i) => {
    const available = (i.area * i.forage * i.efficiency) / 100;
    const perHead = (i.weight * i.intake) / 100;
    const aum = available / (780 * (i.units === 'us' ? 1 : KG_PER_LB));
    if (i.goal === 'days') {
      const head = need(i.head, 'the herd size', 'head');
      return {
        headOut: null,
        daysOut: available / (perHead * head),
        areaPerHead: i.area / head,
        available,
        perHead,
        aum,
      };
    }
    const days = need(i.days, 'the grazing period', 'days');
    const headOut = floor(available / (perHead * days));
    check(
      headOut >= 1,
      'This pasture can’t feed even one animal for that long. Shorten the period.',
      'days',
    );
    return { headOut, daysOut: null, areaPerHead: i.area / headOut, available, perHead, aum };
  },
  examples: [
    {
      title: 'Cow-calf pairs for 30 days',
      inputs: { area: 400, forage: 2000, weight: 1350, intake: 2.7, days: 30 },
      outputs: {
        available: 200000,
        perHead: 36.45,
        aum: 256.4102564,
        headOut: 182,
        areaPerHead: 2.197802198,
      },
    },
    {
      title: 'Days for 300 pairs',
      inputs: { goal: 'days', area: 500, forage: 2000, weight: 1350, head: 300 },
      outputs: {
        available: 250000,
        perHead: 33.75,
        aum: 320.5128205,
        daysOut: 24.69135802,
        areaPerHead: 1.666666667,
      },
    },
    {
      title: 'Rotational paddock in metric',
      inputs: {
        goal: 'days',
        units: 'metric',
        area: 4,
        forage: 3000,
        efficiency: 50,
        weight: 550,
        head: 60,
      },
      outputs: {
        available: 6000,
        perHead: 13.75,
        aum: 16.95863555,
        daysOut: 7.272727273,
        areaPerHead: 0.06666666667,
      },
    },
  ],
  refusals: [{ inputs: { area: 1, forage: 500, weight: 1200, days: 100 }, message: 'even one' }],
});
