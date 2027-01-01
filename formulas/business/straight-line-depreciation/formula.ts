import { check, defineFormula, f } from 'formulast';
import { BOOKS, extra, money, owed, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Straight-line depreciation',
  summary: 'Spreads the cost of an asset evenly over its useful life and builds the schedule.',
  about:
    'Straight-line depreciation charges the same expense every full year until the asset’s book value reaches its salvage value. If the asset was placed in service partway through the year, set the months used in the first year; the remainder then falls into one extra year at the end. Tax depreciation often follows different, accelerated schedules.',
  tags: [
    'depreciation',
    'straight line',
    'book value',
    'fixed assets',
    'salvage value',
    'accounting',
    'depreciation schedule',
    'how much depreciation per year',
  ],
  equation:
    'annual depreciation = (cost − salvage value) ÷ useful life\nbook value = cost − accumulated depreciation',
  caution: BOOKS,
  inputs: {
    cost: owed('Asset cost'),
    salvage: extra('Salvage value'),
    life: f.integer({ label: 'Useful life', unit: 'years', min: 1, max: 100 }),
    firstMonths: f.integer({
      label: 'Months in service in year 1',
      unit: 'months',
      min: 1,
      max: 12,
      default: 12,
      advanced: true,
    }),
  },
  outputs: {
    annual: money('Depreciation per full year'),
    monthly: money('Depreciation per month'),
    base: money('Depreciable amount'),
    rate: pct('Annual rate', 2),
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
    type: 'line',
    table: 'schedule',
    x: 'year',
    y: ['book', 'accumulated'],
    title: 'Book value over time',
  },
  compute: ({ cost, salvage, life, firstMonths }) => {
    check(salvage < cost, 'Salvage value must be less than the cost.', 'salvage');
    const base = cost - salvage;
    const monthly = base / (life * 12);
    const schedule = [];
    let used = 0;
    for (let year = 1; used < life * 12; year++) {
      const m = Math.min(year === 1 ? firstMonths : 12, life * 12 - used);
      used += m;
      const accumulated = used === life * 12 ? base : monthly * used;
      schedule.push({ year, expense: monthly * m, accumulated, book: cost - accumulated });
    }
    return { annual: base / life, monthly, base, rate: 100 / life, schedule };
  },
  examples: [
    {
      title: 'Delivery van',
      inputs: { cost: 45000, salvage: 5000, life: 5 },
      outputs: {
        annual: 8000,
        rate: 20,
        schedule: [{ book: 37000 }, {}, { accumulated: 24000 }, {}, { book: 5000 }],
      },
    },
    {
      title: 'Bought in October',
      inputs: { cost: 12000, life: 3, firstMonths: 3, salvage: 0 },
      outputs: {
        monthly: 333.3333333,
        schedule: [
          { expense: 1000 },
          { expense: 4000 },
          { expense: 4000 },
          { expense: 3000, book: 0 },
        ],
      },
    },
  ],
  refusals: [{ inputs: { cost: 100, salvage: 100, life: 5 }, message: 'less than the cost' }],
});
