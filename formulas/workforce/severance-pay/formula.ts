import { check, defineFormula, f } from 'formulast';
import { amount, extra, money, num } from '../_shared/common';

const weeks = (label: string, d: number, help?: string) =>
  f.number({ label, help, unit: 'weeks', min: 0, max: 520, default: d });

export default defineFormula({
  title: 'Severance pay',
  summary: 'Estimates a severance payout from length of service under a policy you describe.',
  about:
    'Many employers have no legal duty to pay severance and set their own formula, often a number of weeks of pay for each year of service. Describe that policy here: a fixed base, weeks per year, an optional richer rate after a threshold, a minimum, and a cap. Weekly pay is annual salary divided by 52. Unused vacation and employer-paid benefits can be added to see the whole package. The result is before tax. Where a statute or union contract sets severance, use its terms.',
  tags: [
    'severance package',
    'redundancy pay',
    'layoff',
    'termination pay',
    'weeks per year of service',
    'compensation',
    'how much severance will i get',
  ],
  equation:
    'weeks = base + rate × years up to threshold + higher rate × years beyond\nweeks = min(cap, max(minimum, weeks))\nseverance = weeks × annual salary ÷ 52',
  caution:
    'An estimate from the terms you enter, before tax. It isn’t legal advice; statutes, contracts, and the written agreement decide what is owed.',
  inputs: {
    salary: amount('Annual salary', { min: 1, max: 1e8 }),
    years: f.number({ label: 'Years of service', unit: 'years', min: 0, max: 70, step: 0.5 }),
    perYear: weeks('Weeks per year of service', 2),
    base: weeks('Base weeks for everyone', 0),
    minimum: weeks('Minimum', 0),
    cap: f.optional(f.number({ label: 'Maximum', unit: 'weeks', min: 0, max: 520 })),
    partial: f.choice({
      label: 'Partial years',
      options: {
        prorate: 'Prorate',
        down: 'Completed years only',
        nearest: 'Round to nearest year',
      },
      default: 'prorate',
    }),
    vacation: f.number({ label: 'Unused vacation', unit: 'days', min: 0, max: 500, default: 0 }),
    benefits: extra('Benefits per month', {
      max: 1e6,
      help: 'What the employer pays toward benefits during severance.',
    }),
    benefitMonths: f.number({
      label: 'Months of benefits',
      unit: 'months',
      min: 0,
      max: 120,
      default: 0,
    }),
    threshold: f.optional(
      f.number({ label: 'Rate changes after', unit: 'years', min: 0, max: 70, advanced: true }),
    ),
    laterRate: f.number({
      label: 'Weeks per year after that',
      unit: 'weeks',
      min: 0,
      max: 52,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    severance: money('Severance pay'),
    weeks: num('Weeks of severance', 1, 'weeks'),
    months: num('Equivalent months', 1, 'months'),
    weekly: money('Weekly pay'),
    counted: num('Years counted', 2, 'years'),
    limit: f.optional(f.text({ label: 'Limit applied' })),
    vacationPay: f.optional(money('Vacation payout')),
    benefitValue: f.optional(money('Value of benefits')),
    total: money('Total package'),
  },
  compute: (i) => {
    check(i.cap === null || i.cap >= i.minimum, 'The maximum can’t be below the minimum.', 'cap');
    const counted =
      i.partial === 'down'
        ? Math.floor(i.years)
        : i.partial === 'nearest'
          ? Math.floor(i.years + 0.5)
          : i.years;
    const early = i.threshold === null ? counted : Math.min(counted, i.threshold);
    const raw = i.base + early * i.perYear + (counted - early) * i.laterRate;
    let w = raw;
    let limit: string | null = null;
    if (raw < i.minimum) {
      w = i.minimum;
      limit = 'Raised to the minimum';
    } else if (i.cap !== null && raw > i.cap) {
      w = i.cap;
      limit = 'Held at the maximum';
    }
    const weekly = i.salary / 52;
    const severance = w * weekly;
    const vacationPay = (i.vacation * weekly) / 5;
    const benefitValue = i.benefits * i.benefitMonths;
    return {
      severance,
      weeks: w,
      months: (w * 12) / 52,
      weekly,
      counted,
      limit,
      vacationPay: vacationPay > 0 ? vacationPay : null,
      benefitValue: benefitValue > 0 ? benefitValue : null,
      total: severance + vacationPay + benefitValue,
    };
  },
  examples: [
    {
      title: 'Two weeks per year after 6.5 years',
      inputs: { salary: 78000, years: 6.5, cap: 26, vacation: 8, benefits: 700, benefitMonths: 3 },
      outputs: {
        severance: 19500,
        weeks: 13,
        months: 3,
        weekly: 1500,
        vacationPay: 2400,
        benefitValue: 2100,
        total: 24000,
      },
    },
    {
      title: 'Long service hits the cap',
      inputs: { salary: 104000, years: 18, cap: 26 },
      outputs: { severance: 52000, weeks: 26, limit: 'Held at the maximum' },
    },
    {
      title: 'Short service gets the minimum',
      inputs: { salary: 52000, years: 0.8, partial: 'down', minimum: 4 },
      outputs: { severance: 4000, counted: 0, limit: 'Raised to the minimum' },
    },
    {
      title: 'Tiered policy with a base',
      inputs: {
        salary: 52000,
        years: 8.5,
        partial: 'nearest',
        base: 2,
        perYear: 1,
        threshold: 5,
        laterRate: 2,
      },
      outputs: { counted: 9, weeks: 15, severance: 15000 },
    },
  ],
  refusals: [
    { inputs: { salary: 50000, years: 3, minimum: 8, cap: 4 }, message: 'below the minimum' },
  ],
});
