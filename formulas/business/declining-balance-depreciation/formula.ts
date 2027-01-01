import { check, defineFormula, f } from 'formulast';
import { BOOKS, extra, money, owed, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Declining-balance depreciation',
  summary: 'Builds an accelerated depreciation schedule, such as double-declining balance.',
  about:
    'Declining-balance depreciation applies a fixed percentage to the remaining book value each year, so more of the cost is written off early. A factor of 2 gives double-declining balance and 1.5 gives the 150% method. Book value never drops below salvage. By default the schedule switches to straight-line once that gives a larger charge, as tax systems such as MACRS do; otherwise any excess over salvage is written off in the final year. Each year is treated as a full year.',
  tags: [
    'depreciation',
    'double declining balance',
    'ddb',
    'accelerated depreciation',
    'reducing balance',
    'book value',
    'fixed assets',
    'accounting',
    'how to depreciate faster',
  ],
  equation:
    'rate = factor ÷ useful life\ndepreciation = min(book value × rate, book value − salvage)\nwith switch: max(that, (book value − salvage) ÷ years left)',
  sources: [
    {
      title: 'IRS Publication 946, How To Depreciate Property',
      url: 'https://www.irs.gov/publications/p946',
    },
  ],
  caution: BOOKS,
  inputs: {
    cost: owed('Asset cost'),
    salvage: extra('Salvage value'),
    life: f.integer({ label: 'Useful life', unit: 'years', min: 1, max: 100 }),
    factor: f.number({
      label: 'Acceleration factor',
      unit: '×',
      min: 1,
      max: 3,
      step: 0.25,
      default: 2,
    }),
    switchOver: f.boolean({ label: 'Switch to straight-line when larger', default: true }),
  },
  outputs: {
    first: money('First-year depreciation'),
    rate: pct('Declining rate', 2),
    switched: f.text({ label: 'Switch to straight-line' }),
    schedule: f.table({
      label: 'Depreciation schedule',
      columns: {
        year: f.integer({ label: 'Year' }),
        expense: money('Expense'),
        accumulated: money('Accumulated'),
        book: money('Book value'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'schedule',
    x: 'year',
    y: ['expense'],
    title: 'Depreciation each year',
  },
  compute: ({ cost, salvage, life, factor, switchOver }) => {
    check(salvage < cost, 'Salvage value must be less than the cost.', 'salvage');
    const rate = Math.min(1, factor / life);
    let book = cost;
    let at = 0;
    const schedule = [];
    for (let year = 1; year <= life; year++) {
      const left = book - salvage;
      const even = left / (life - year + 1);
      let expense = Math.min(left, book * rate);
      if (switchOver && (at || even > expense)) {
        if (!at) at = year;
        expense = even;
      }
      if (year === life) expense = left;
      book = year === life ? salvage : book - expense;
      schedule.push({ year, expense, accumulated: cost - book, book });
    }
    return {
      first: schedule[0].expense,
      rate: rate * 100,
      switched: !switchOver ? 'Off' : at ? `In year ${at}` : 'Not needed',
      schedule,
    };
  },
  examples: [
    {
      title: 'Machine over seven years',
      inputs: { cost: 100000, salvage: 10000, life: 7 },
      outputs: {
        first: 28571.42857,
        rate: 28.57142857,
        switched: 'Not needed',
        schedule: [
          { expense: 28571.42857, book: 71428.57143 },
          { expense: 20408.16327, book: 51020.40816 },
          { expense: 14577.25948, book: 36443.14869 },
          { expense: 10412.3282, book: 26030.82049 },
          { expense: 7437.377283, book: 18593.44321 },
          { expense: 5312.412345, book: 13281.03086 },
          { expense: 3281.030863, book: 10000 },
        ],
      },
    },
    {
      title: 'Five-year class, no salvage',
      inputs: { cost: 10000, life: 5, salvage: 0 },
      outputs: {
        switched: 'In year 4',
        schedule: [
          { expense: 4000 },
          { expense: 2400 },
          { expense: 1440 },
          { expense: 1080 },
          { expense: 1080 },
        ],
      },
    },
    {
      title: '150% without switching',
      inputs: { cost: 20000, salvage: 2000, life: 6, factor: 1.5, switchOver: false },
      outputs: {
        first: 5000,
        rate: 25,
        switched: 'Off',
        schedule: [
          { expense: 5000, book: 15000 },
          { expense: 3750, book: 11250 },
          { expense: 2812.5, book: 8437.5 },
          { expense: 2109.375, book: 6328.125 },
          { expense: 1582.03125, book: 4746.09375 },
          { expense: 2746.09375, book: 2000 },
        ],
      },
    },
  ],
});
