import { dayNumber, defineFormula, f, WEEKDAYS } from 'formulast';
import { dow, iso, longDate } from '../_shared/w1-cal';
import { resolve } from './grammar';

export default defineFormula({
  title: 'Relative date',
  summary: 'Turns an English phrase such as "2 weeks after next friday" into a calendar date.',
  about:
    'Resolves one English phrase against the reference date you give and shows each step. By default "next friday" is the nearest Friday after the reference date, 1 to 7 days ahead, and "last friday" is the nearest one before it. You can switch both to mean that day in the following or previous calendar week. "This friday" is the Friday of the current week, and a bare "friday" is the nearest one on or after the reference date. A month or quarter without a year falls in the reference year. "Next march" is the first March that starts after the current month. Months and years are applied before days and clamp to the end of a shorter month. Quarters follow the calendar year. Business days are Monday to Friday except listed holidays. Times of day, other languages, and unknown phrases are refused.',
  equation: [
    'date = today | tomorrow | yesterday | 2027-03-05 | march 5 [2027]',
    'date = [this | next | last] weekday | weekday [of] (this | next | last) week',
    'date = in amount | amount ago | amount from now | amount (after | before | from) date',
    'date = date (+ | - | plus | minus) amount',
    'date = (start | end) of period | (month | quarter | year) end',
    'date = (first … fifth | 12th | last | second to last) kind (of | in) period | 15th of period',
    'date = kind (after | before | on or after | on or before) date | next business day',
    'kind = weekday | day | business day',
    'period = [this | next | last] (week | month | quarter | year) | [next | last] (march | q3) | march 2028 | q3 2028 | 2028 | month of date',
    'amount = (3 | three | a) (days | weeks | fortnights | months | quarters | years | business days) [and amount]',
  ].join('\n'),
  tags: [
    'dates',
    'what date is next friday',
    'natural language date',
    'days from today',
    'end of quarter',
    'business days from today',
    'relative date parser',
  ],
  inputs: {
    phrase: f.text({
      label: 'Phrase',
      maxLength: 160,
      help: 'For example "in 3 weeks", "end of next quarter", "third thursday of november", or "5 business days from today".',
    }),
    reference: f.date({ label: 'Reference date', help: 'The date that "today" means.' }),
    nextMeans: f.choice({
      label: '"Next friday" means',
      options: {
        nearest: 'The nearest Friday ahead',
        week: 'Friday of next week',
      },
      default: 'nearest',
      help: 'Applies to every weekday and, in reverse, to "last friday".',
    }),
    weekStart: f.choice({
      label: 'Weeks start on',
      options: { mon: 'Monday', sun: 'Sunday', sat: 'Saturday' },
      default: 'mon',
      advanced: true,
    }),
    holidays: f.list({
      label: 'Holidays',
      of: f.date({ label: 'Holiday' }),
      max: 100,
      default: [],
      advanced: true,
      help: 'Skipped when counting business days.',
    }),
  },
  outputs: {
    date: f.date({ label: 'Date' }),
    weekday: f.text({ label: 'Weekday' }),
    offset: f.integer({ label: 'Days from reference', unit: 'days' }),
    written: f.text({ label: 'In full' }),
    steps: f.table({
      label: 'How it was read',
      columns: { step: f.text({ label: 'Step' }), date: f.date({ label: 'Date' }) },
    }),
  },
  compute: ({ phrase, reference, nextMeans, weekStart, holidays }) => {
    const today = dayNumber(reference);
    const r = resolve(phrase, {
      today,
      weekStart: weekStart === 'mon' ? 0 : weekStart === 'sun' ? 6 : 5,
      byWeek: nextMeans === 'week',
      holidays: new Set(holidays.map(dayNumber)),
    });
    return {
      date: iso(r.day),
      weekday: WEEKDAYS[dow(r.day)],
      offset: r.day - today,
      written: longDate(r.day),
      steps: r.steps.map((s) => ({ step: s.step, date: iso(s.day) })),
    };
  },
  checks: { 'The last step is the answer': (o) => o.steps[o.steps.length - 1].date === o.date },
  probes: [
    { phrase: '20000 business days after 20000 business days after today' },
    { phrase: 'end of week', reference: '9999-12-31' },
    { phrase: 'yesterday', reference: '0001-01-01' },
  ],
  examples: [
    {
      title: 'Two weeks after next Friday',
      inputs: { phrase: '2 weeks after next friday', reference: '2027-01-13' },
      outputs: { date: '2027-01-29', weekday: 'Friday', offset: 16 },
    },
    {
      title: 'End of next quarter',
      inputs: { phrase: 'end of next quarter', reference: '2027-01-13' },
      outputs: { date: '2027-06-30', weekday: 'Wednesday' },
    },
    {
      title: 'Third Thursday of November',
      inputs: { phrase: 'third thursday of november', reference: '2027-01-13' },
      outputs: { date: '2027-11-18' },
    },
    {
      title: 'Business days over the holidays',
      inputs: {
        phrase: '5 business days from today',
        reference: '2026-12-23',
        holidays: ['2026-12-25', '2027-01-01'],
      },
      outputs: { date: '2026-12-31' },
    },
    {
      title: 'Next Friday as Friday of next week',
      inputs: { phrase: 'next friday', reference: '2027-01-13', nextMeans: 'week' },
      outputs: { date: '2027-01-22' },
    },
    {
      title: 'Month end clamping',
      inputs: { phrase: 'in 1 month and 10 days', reference: '2027-01-31' },
      outputs: { date: '2027-03-10' },
    },
  ],
  refusals: [
    { inputs: { phrase: 'sometime soon', reference: '2027-01-13' }, message: "Don't understand" },
    {
      inputs: { phrase: 'fifth monday of february 2027', reference: '2027-01-13' },
      message: 'has no',
    },
  ],
});
