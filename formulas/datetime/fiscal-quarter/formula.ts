import { dayNumber, defineFormula, f, parseDate } from 'formulast';
import { MONTH_KEYS, monthField, shiftMonths, ymd } from '../_shared/calendar';
import { dateOf } from '../_shared/clock';

export default defineFormula({
  title: 'Fiscal quarter',
  summary: 'Finds the fiscal year and quarter for a date, given the month the fiscal year starts.',
  about:
    'Choose the first month of your organization’s fiscal year: October for the US federal government, July for Australia, April in much of the UK and India, February for many retailers. Most organizations name the fiscal year after the calendar year it ends in. Quarters here are three whole calendar months, so 4-4-5 retail calendars and years starting mid-month are not modeled.',
  tags: [
    'fiscal year',
    'financial year',
    'fy',
    'accounting period',
    'quarter',
    'budget year',
    'q1',
    'what quarter is it',
  ],
  inputs: {
    date: f.date({ label: 'Date' }),
    startMonth: monthField('Fiscal year starts in', 'oct'),
    naming: f.choice({
      label: 'Name the fiscal year by',
      default: 'end',
      when: { startMonth: MONTH_KEYS.filter((m) => m !== 'jan') },
      advanced: true,
      options: { end: 'The year it ends in', start: 'The year it starts in' },
    }),
  },
  outputs: {
    period: f.text({ label: 'Fiscal period' }),
    quarter: f.integer({ label: 'Quarter' }),
    fiscalYear: f.text({ label: 'Fiscal year' }),
    quarterStart: f.date({ label: 'Quarter starts' }),
    quarterEnd: f.date({ label: 'Quarter ends' }),
    daysLeftInQuarter: f.integer({ label: 'Days left in quarter', unit: 'days' }),
    yearStart: f.date({ label: 'Fiscal year starts' }),
    yearEnd: f.date({ label: 'Fiscal year ends' }),
    fiscalMonth: f.integer({ label: 'Month of the fiscal year' }),
    yearProgress: f.percent({
      label: 'Share of fiscal year elapsed',
      decimals: 1,
      help: 'Counting this day as complete.',
    }),
  },
  compute: ({ date, startMonth, naming }) => {
    const { year, month } = parseDate(date);
    const s = MONTH_KEYS.indexOf(startMonth) + 1;
    const y0 = month >= s ? year : year - 1;
    const yearStart = shiftMonths(ymd(Math.max(1, y0), s, 1), y0 < 1 ? -12 : 0, 'date');
    const idx = (month - s + 12) % 12;
    const q = Math.floor(idx / 3);
    const quarterStart = shiftMonths(yearStart, q * 3, 'date');
    const qEnd = dayNumber(shiftMonths(yearStart, q * 3 + 3, 'date')) - 1;
    const yStart = dayNumber(yearStart);
    const yEnd = dayNumber(shiftMonths(yearStart, 12, 'date')) - 1;
    const n = dayNumber(date);
    const fy = naming === 'start' || s === 1 ? y0 : y0 + 1;
    return {
      period: `Q${q + 1} FY${fy}`,
      quarter: q + 1,
      fiscalYear: `FY${fy}`,
      quarterStart,
      quarterEnd: dateOf(qEnd),
      daysLeftInQuarter: qEnd - n,
      yearStart,
      yearEnd: dateOf(yEnd),
      fiscalMonth: idx + 1,
      yearProgress: ((n - yStart + 1) / (yEnd - yStart + 1)) * 100,
    };
  },
  examples: [
    {
      title: 'US federal fiscal year',
      inputs: { date: '2027-01-15', startMonth: 'oct' },
      outputs: {
        period: 'Q2 FY2027',
        quarterStart: '2027-01-01',
        quarterEnd: '2027-03-31',
        yearStart: '2026-10-01',
        yearEnd: '2027-09-30',
        daysLeftInQuarter: 75,
        fiscalMonth: 4,
      },
    },
    {
      title: 'First day of a new fiscal year',
      inputs: { date: '2026-10-01', startMonth: 'oct' },
      outputs: { period: 'Q1 FY2027' },
    },
    {
      title: 'Retail year starting in February',
      inputs: { date: '2027-01-31', startMonth: 'feb', naming: 'start' },
      outputs: {
        period: 'Q4 FY2026',
        quarterStart: '2026-11-01',
        quarterEnd: '2027-01-31',
        daysLeftInQuarter: 0,
        yearProgress: 100,
      },
    },
    {
      title: 'Calendar-aligned year',
      inputs: { date: '2027-08-20', startMonth: 'jan' },
      outputs: { period: 'Q3 FY2027', quarterEnd: '2027-09-30' },
    },
  ],
});
