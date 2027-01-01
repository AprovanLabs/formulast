import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'How much value will my car lose?',
  summary: 'Projects a car’s resale value year by year and the depreciation cost of owning it.',
  about:
    'New cars usually lose the most value in their first year and a steadier share after that. Each year’s loss is a percentage of the value at the start of that year. Rates differ widely by make, model, mileage, and market, so adjust them to match listings for similar cars. For a used car, set both rates the same.',
  tags: [
    'car depreciation',
    'resale value',
    'vehicle value',
    'cost of ownership',
    'trade-in',
    'car value',
    'depreciation',
  ],
  equation:
    'value after year 1 = price × (1 − first-year rate)\nvalue after each later year = previous value × (1 − yearly rate)',
  inputs: {
    price: f.money({ label: 'Purchase price', min: 1, max: 1e8 }),
    years: f.integer({ label: 'Years owned', min: 1, max: 30, default: 5 }),
    firstYear: f.percent({ label: 'Loss in the first year', min: 0, max: 90, default: 20 }),
    laterYears: f.percent({ label: 'Loss in each later year', min: 0, max: 90, default: 15 }),
    distancePerYear: f.number({
      label: 'Distance driven per year',
      min: 1,
      max: 1e6,
      default: 12000,
      advanced: true,
      help: 'In miles or kilometers, for the cost per unit of distance.',
    }),
  },
  outputs: {
    value: f.money({ label: 'Value at the end' }),
    lost: f.money({ label: 'Value lost' }),
    lostPercent: f.percent({ label: 'Share of value lost', decimals: 1 }),
    perYear: f.money({ label: 'Average loss per year' }),
    perMonth: f.money({ label: 'Average loss per month' }),
    perDistance: f.money({ label: 'Loss per mile or km', decimals: 3 }),
    schedule: f.table({
      label: 'Value by year',
      columns: {
        year: f.integer({ label: 'Year' }),
        value: f.money({ label: 'Value' }),
        drop: f.money({ label: 'Lost that year' }),
      },
    }),
  },
  chart: { type: 'line', table: 'schedule', x: 'year', y: ['value'], title: 'Projected value' },
  compute: ({ price, years, firstYear, laterYears, distancePerYear }) => {
    const schedule = [{ year: 0, value: price, drop: 0 }];
    let value = price;
    for (let year = 1; year <= years; year++) {
      const drop = (value * (year === 1 ? firstYear : laterYears)) / 100;
      value -= drop;
      schedule.push({ year, value, drop });
    }
    const lost = price - value;
    return {
      value,
      lost,
      lostPercent: (lost / price) * 100,
      perYear: lost / years,
      perMonth: lost / years / 12,
      perDistance: lost / (years * distancePerYear),
      schedule,
    };
  },
  examples: [
    {
      title: 'New car over five years',
      inputs: { price: 35000 },
      outputs: { value: 14616.175, perYear: 4076.765, perDistance: 0.33973 },
      tolerance: 0.001,
    },
    {
      title: 'Used car for two years',
      inputs: { price: 20000, years: 2, firstYear: 10, laterYears: 10 },
      outputs: {
        value: 16200,
        lost: 3800,
        lostPercent: 19,
        schedule: [{ value: 20000 }, { drop: 2000 }, { drop: 1800 }],
      },
    },
  ],
});
