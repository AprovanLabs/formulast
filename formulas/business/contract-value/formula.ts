import { check, defineFormula, f, sum } from 'formulast';
import { extra, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Contract value',
  summary: 'Totals a subscription contract’s value across ramps, discounts, and one-time fees.',
  about:
    'Total contract value (TCV) is everything a customer commits to pay over the full term, one-time fees included. Annual contract value (ACV) spreads that value over the years of the term so deals of different lengths can be compared. Split the contract into phases to model a ramp in seats or price, an introductory discount, or free months at 100% off. For an annual price, enter one twelfth of it. Companies define ACV differently. By default it leaves out one-time fees and scales terms under a year up to twelve months, and both choices can be changed. Amounts are undiscounted and assume the customer pays for the whole term.',
  tags: [
    'tcv',
    'acv',
    'total contract value',
    'annual contract value',
    'bookings',
    'saas',
    'multi-year contract',
    'ramped deal',
    'subscription',
    'how to calculate acv',
  ],
  equation:
    'phase value = months × monthly price × (1 − discount)\nTCV = Σ phase values + one-time fees\nACV = recurring value × 12 ÷ months in term\nexit run rate = monthly price in the last phase after discount × 12',
  sources: [
    {
      title: 'Wall Street Prep, Annual contract value (ACV)',
      url: 'https://www.wallstreetprep.com/knowledge/annual-contract-value-acv/',
    },
    {
      title: 'Wall Street Prep, Total contract value (TCV)',
      url: 'https://www.wallstreetprep.com/knowledge/total-contract-value-tcv/',
    },
  ],
  inputs: {
    phases: f.table({
      label: 'Contract phases',
      help: 'In order. Use one row for a flat contract.',
      min: 1,
      max: 40,
      columns: {
        months: f.integer({ label: 'Months', min: 1, max: 240, default: 12 }),
        price: f.money({ label: 'Monthly list price', min: 0, max: 1e9 }),
        discount: f.percent({ label: 'Discount', min: 0, max: 100, default: 0 }),
      },
    }),
    fees: extra('One-time fees', 'Setup, onboarding, or other charges billed once.'),
    includeFees: f.boolean({
      label: 'Count one-time fees in ACV',
      default: false,
      advanced: true,
    }),
    annualize: f.boolean({
      label: 'Scale terms under a year up to 12 months',
      help: 'Turn off to cap ACV at the value of a short contract.',
      default: true,
      advanced: true,
    }),
  },
  outputs: {
    tcv: money('Total contract value'),
    acv: money('Annual contract value'),
    recurring: money('Recurring value'),
    term: f.integer({ label: 'Term', unit: 'months' }),
    averageMonthly: money('Average monthly recurring value'),
    exitRunRate: money('Annual run rate at end of term'),
    discounts: money('Total discounts'),
    discountShare: pct('Overall discount'),
    years: f.table({
      label: 'By contract year',
      help: 'One-time fees are shown in the first year.',
      columns: {
        year: f.integer({ label: 'Year' }),
        length: f.integer({ label: 'Months' }),
        subscription: money('Recurring'),
        oneTime: money('One-time'),
        total: money('Total'),
      },
    }),
  },
  compute: ({ phases, fees, includeFees, annualize }) => {
    const term = sum(phases.map((p) => p.months));
    check(term <= 240, 'Keep the whole contract to 240 months or fewer.', 'phases');
    const list = sum(phases.map((p) => p.months * p.price));
    check(list > 0, 'Give at least one phase a price above zero.', 'phases');
    const years = Array.from({ length: Math.ceil(term / 12) }, (_, y) => ({
      year: y + 1,
      length: Math.min(12, term - y * 12),
      subscription: 0,
      oneTime: y === 0 ? fees : 0,
      total: y === 0 ? fees : 0,
    }));
    let start = 0;
    let net = 0;
    for (const p of phases) {
      net = p.price * (1 - p.discount / 100);
      const end = start + p.months;
      while (start < end) {
        const row = years[Math.floor(start / 12)];
        const span = Math.min(end, row.year * 12) - start;
        row.subscription += span * net;
        row.total += span * net;
        start += span;
      }
    }
    const recurring = sum(years.map((y) => y.subscription));
    const base = recurring + (includeFees ? fees : 0);
    const months = annualize ? term : Math.max(term, 12);
    const discounts = Math.max(0, list - recurring);
    return {
      tcv: recurring + fees,
      acv: (base * 12) / months,
      recurring,
      term,
      averageMonthly: recurring / term,
      exitRunRate: net * 12,
      discounts,
      discountShare: (discounts / list) * 100,
      years,
    };
  },
  examples: [
    {
      title: 'Three-year ramp with free months',
      inputs: {
        phases: [
          { months: 3, price: 5000, discount: 100 },
          { months: 9, price: 5000, discount: 20 },
          { months: 12, price: 7500, discount: 10 },
          { months: 12, price: 10000, discount: 0 },
        ],
        fees: 15000,
      },
      outputs: {
        tcv: 252000,
        acv: 79000,
        recurring: 237000,
        term: 36,
        averageMonthly: 6583.33333333,
        exitRunRate: 120000,
        discounts: 33000,
        discountShare: 12.22222222,
        years: [
          { subscription: 36000, oneTime: 15000, total: 51000 },
          { subscription: 81000, total: 81000 },
          { subscription: 120000, total: 120000 },
        ],
      },
    },
    {
      title: 'Two years with a one-time fee',
      inputs: { phases: [{ months: 24, price: 200 }], fees: 400 },
      outputs: { tcv: 5200, acv: 2400, recurring: 4800 },
    },
    {
      title: 'Four flat years',
      inputs: { phases: [{ months: 48, price: 125 }] },
      outputs: { tcv: 6000, acv: 1500, discounts: 0 },
    },
    {
      title: 'Six-month pilot, annualized',
      inputs: { phases: [{ months: 6, price: 2000, discount: 10 }], fees: 1000 },
      outputs: { tcv: 11800, acv: 21600, discounts: 1200 },
    },
    {
      title: 'Six-month pilot, not annualized',
      inputs: {
        phases: [{ months: 6, price: 2000, discount: 10 }],
        fees: 1000,
        annualize: false,
      },
      outputs: { tcv: 11800, acv: 10800 },
    },
    {
      title: 'Fees counted in ACV',
      inputs: { phases: [{ months: 18, price: 1000 }], fees: 3000, includeFees: true },
      outputs: {
        tcv: 21000,
        acv: 14000,
        years: [{ total: 15000 }, { length: 6, total: 6000 }],
      },
    },
  ],
  refusals: [
    { inputs: { phases: [{ months: 12, price: 0 }] }, message: 'price above zero' },
    {
      inputs: {
        phases: [
          { months: 200, price: 10 },
          { months: 100, price: 10 },
        ],
      },
      message: '240 months',
    },
  ],
});
