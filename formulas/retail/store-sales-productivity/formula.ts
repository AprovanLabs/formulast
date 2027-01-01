import { check, defineFormula, f } from 'formulast';
import { cash, count, pct, positive } from '../_shared/fields';

const opt = (label: string, help?: string) =>
  f.optional(f.integer({ label, help, min: 1, max: 1e11 }));

export default defineFormula({
  title: 'Store sales productivity',
  summary:
    'Turns a store’s sales, floor space, and traffic into the standard retail productivity measures.',
  about:
    'These ratios let you compare stores of different sizes or track one store over time. Sales per square foot or square meter is normally quoted for a full year and on selling space only, so keep the basis consistent. Average transaction value splits into units per transaction and the average price per unit, which shows whether baskets are changing in size or in price. Add visitor counts for conversion, labor hours for staff productivity, and last year’s sales for comparable growth.',
  tags: [
    'sales per square foot',
    'average transaction value',
    'atv',
    'units per transaction',
    'upt',
    'store conversion rate',
    'retail kpis',
    'comp sales',
    'average basket',
  ],
  equation:
    'sales per area = sales ÷ selling area\naverage transaction value = sales ÷ transactions\nunits per transaction = units ÷ transactions\nconversion = transactions ÷ visitors',
  inputs: {
    sales: positive('Net sales'),
    areaUnit: f.choice({
      label: 'Area unit',
      default: 'ft2',
      options: { ft2: 'Square feet', m2: 'Square meters' },
    }),
    area: f.number({
      label: 'Selling area',
      unit: 'ft²',
      min: 1,
      max: 1e8,
      follows: { areaUnit: { m2: { unit: 'm²' } } },
    }),
    transactions: count('Transactions', 1),
    units: opt('Units sold'),
    visitors: opt('Visitors', 'Foot traffic through the door.'),
    hours: f.optional(f.number({ label: 'Labor hours', unit: 'h', min: 0.1, max: 1e9 })),
    prior: f.optional(
      f.money({ label: 'Sales in the same period last year', min: 0.01, max: 1e11 }),
    ),
  },
  outputs: {
    perArea: f.money({
      label: 'Sales per square foot',
      follows: { areaUnit: { m2: { label: 'Sales per square meter' } } },
    }),
    atv: cash('Average transaction value'),
    upt: f.optional(f.number({ label: 'Units per transaction', decimals: 2 })),
    aur: f.optional(cash('Average unit retail')),
    conversion: f.optional(pct('Conversion rate')),
    perVisitor: f.optional(cash('Sales per visitor')),
    perHour: f.optional(cash('Sales per labor hour')),
    growth: f.optional(pct('Growth on last year')),
  },
  compute: ({ sales, area, transactions, units, visitors, hours, prior }) => {
    check(
      visitors === null || transactions <= visitors,
      'There are more transactions than visitors. Check both counts.',
      'visitors',
    );
    return {
      perArea: sales / area,
      atv: sales / transactions,
      upt: units === null ? null : units / transactions,
      aur: units === null ? null : sales / units,
      conversion: visitors === null ? null : (100 * transactions) / visitors,
      perVisitor: visitors === null ? null : sales / visitors,
      perHour: hours === null ? null : sales / hours,
      growth: prior === null ? null : 100 * (sales / prior - 1),
    };
  },
  examples: [
    {
      title: 'Specialty store, full year',
      inputs: {
        sales: 1200000,
        area: 3000,
        transactions: 24000,
        units: 54000,
        visitors: 100000,
        hours: 8000,
        prior: 1100000,
      },
      outputs: {
        perArea: 400,
        atv: 50,
        upt: 2.25,
        aur: 22.22222222,
        conversion: 24,
        perVisitor: 12,
        perHour: 150,
        growth: 9.090909091,
      },
    },
    {
      title: 'One month in square meters',
      inputs: { sales: 84000, areaUnit: 'm2', area: 240, transactions: 2100 },
      outputs: { perArea: 350, atv: 40, upt: null },
    },
  ],
  refusals: [
    {
      inputs: { sales: 1000, area: 100, transactions: 50, visitors: 40 },
      message: 'more transactions',
    },
  ],
});
