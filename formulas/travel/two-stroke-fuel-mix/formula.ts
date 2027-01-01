import { defineFormula, f } from 'formulast';

const RATIOS = [16, 20, 24, 25, 32, 40, 50, 100];

export default defineFormula({
  title: 'Two-stroke fuel mix',
  summary: 'Works out how much oil to add to gasoline for a two-stroke mix ratio.',
  about:
    'A 50:1 mix means 50 parts gasoline to one part two-stroke oil by volume. The oil amount here is the gasoline volume divided by the ratio, the convention used on equipment makers’ mixing charts. Use the ratio printed in your owner’s manual. Many modern handheld tools call for 50:1 or 40:1, and older engines often need a richer mix such as 32:1. Pour the oil into the can first, then add the gasoline and shake.',
  tags: [
    '2 stroke mix',
    'fuel oil mix',
    '50:1 mix',
    '40:1 mix',
    'gas oil ratio',
    'premix',
    'chainsaw fuel',
    'how much oil per gallon',
    'two cycle oil',
    'mixing ratio',
  ],
  equation: 'oil = gasoline ÷ ratio\n1 US gallon = 128 fl oz, so 50:1 takes 2.56 fl oz per gallon',
  caution:
    'Follow the ratio and oil type in the engine maker’s manual. Too little oil can seize the engine.',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'us',
      options: { us: 'US gallons and fluid ounces', metric: 'Liters and milliliters' },
    }),
    fuel: f.number({
      label: 'Gasoline',
      unit: 'gal',
      min: 0.01,
      max: 10000,
      follows: { units: { metric: { unit: 'L' } } },
    }),
    ratio: f.number({
      label: 'Parts gasoline per part oil',
      min: 5,
      max: 200,
      default: 50,
      help: 'Enter 50 for a 50:1 mix.',
    }),
  },
  outputs: {
    oil: f.number({
      label: 'Oil to add',
      unit: 'fl oz',
      decimals: 2,
      follows: { units: { metric: { unit: 'mL', decimals: 0 } } },
    }),
    oilOther: f.number({
      label: 'Oil in milliliters',
      unit: 'mL',
      decimals: 0,
      follows: { units: { metric: { label: 'Oil in fluid ounces', unit: 'fl oz', decimals: 2 } } },
    }),
    perUnit: f.number({
      label: 'Oil per gallon',
      unit: 'fl oz',
      decimals: 2,
      follows: { units: { metric: { label: 'Oil per liter', unit: 'mL', decimals: 1 } } },
    }),
    share: f.percent({ label: 'Oil as a share of gasoline', decimals: 2 }),
    chart: f.table({
      label: 'Common ratios for this amount',
      columns: {
        mix: f.text({ label: 'Mix' }),
        amount: f.number({
          label: 'Oil',
          unit: 'fl oz',
          decimals: 2,
          follows: { units: { metric: { unit: 'mL', decimals: 0 } } },
        }),
      },
    }),
  },
  compute: ({ units, fuel, ratio }) => {
    const us = units === 'us';
    const per = (us ? 128 : 1000) / ratio;
    const oil = fuel * per;
    const ML = 29.5735295625;
    return {
      oil,
      oilOther: us ? oil * ML : oil / ML,
      perUnit: per,
      share: 100 / ratio,
      chart: RATIOS.map((r) => ({ mix: `${r}:1`, amount: (fuel * (us ? 128 : 1000)) / r })),
    };
  },
  examples: [
    {
      title: '2.5 gallons at 50:1',
      inputs: { fuel: 2.5 },
      outputs: { oil: 6.4, perUnit: 2.56, share: 2, oilOther: 189.2705892 },
    },
    { title: 'One gallon at 40:1', inputs: { fuel: 1, ratio: 40 }, outputs: { oil: 3.2 } },
    { title: 'Five gallons at 32:1', inputs: { fuel: 5, ratio: 32 }, outputs: { oil: 20 } },
    {
      title: 'Five liters at 50:1',
      inputs: { units: 'metric', fuel: 5 },
      outputs: { oil: 100, perUnit: 20, oilOther: 3.38140227 },
    },
    {
      title: 'Ten liters at 25:1',
      inputs: { units: 'metric', fuel: 10, ratio: 25 },
      outputs: { oil: 400, share: 4 },
    },
  ],
});
