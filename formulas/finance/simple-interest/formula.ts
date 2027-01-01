import { defineFormula, f } from 'formulast';
import { amount, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Simple interest',
  summary: 'Calculates simple interest on a fixed principal over a span of days, months, or years.',
  about:
    'Simple interest is charged on the original principal only, so it grows by the same amount every period. It suits short-term loans, many promissory notes, and quick estimates. Some lenders count a year as 360 days, which raises the interest on a loan measured in days. Savings accounts and credit cards usually compound instead.',
  tags: [
    'simple interest',
    'interest',
    'principal',
    'loan',
    'savings',
    'day count',
    'i = prt',
    'interest will i earn or owe',
  ],
  equation: 'interest = principal × annual rate × years\ntotal = principal + interest',
  inputs: {
    principal: amount('Principal'),
    rate: rate('Annual interest rate', { max: 1000 }),
    timeUnit: f.choice({
      label: 'Time measured in',
      default: 'years',
      options: { years: 'Years', months: 'Months', days: 'Days' },
    }),
    time: f.number({
      label: 'Length of time',
      unit: 'years',
      min: 0,
      max: 36500,
      follows: { timeUnit: { months: { unit: 'months' }, days: { unit: 'days' } } },
    }),
    dayCount: f.choice({
      label: 'Days in a year',
      default: 'actual',
      when: { timeUnit: 'days' },
      options: { actual: '365 days', bankers: '360 days' },
    }),
  },
  outputs: {
    interest: money('Interest'),
    total: money('Principal plus interest'),
    perYear: money('Interest per year'),
    perMonth: money('Interest per month'),
    share: pct('Interest as a share of principal'),
  },
  compute: ({ principal, rate, time, timeUnit, dayCount }) => {
    const perYearCount =
      timeUnit === 'years' ? 1 : timeUnit === 'months' ? 12 : dayCount === 'bankers' ? 360 : 365;
    const perYear = (principal * rate) / 100;
    const interest = (perYear * time) / perYearCount;
    return {
      interest,
      total: principal + interest,
      perYear,
      perMonth: perYear / 12,
      share: (rate * time) / perYearCount,
    };
  },
  examples: [
    {
      title: 'Three-year personal loan',
      inputs: { principal: 5000, rate: 6, time: 3 },
      outputs: { interest: 900, total: 5900, perYear: 300, perMonth: 25, share: 18 },
    },
    {
      title: 'Eighteen months',
      inputs: { principal: 12000, rate: 4.5, time: 18, timeUnit: 'months' },
      outputs: { interest: 810, total: 12810 },
    },
    {
      title: '90 days on a 360-day year',
      inputs: { principal: 20000, rate: 8, time: 90, timeUnit: 'days', dayCount: 'bankers' },
      outputs: { interest: 400, share: 2 },
    },
    {
      title: '73 days on a 365-day year',
      inputs: { principal: 10000, rate: 5, time: 73, timeUnit: 'days' },
      outputs: { interest: 100 },
    },
  ],
});
