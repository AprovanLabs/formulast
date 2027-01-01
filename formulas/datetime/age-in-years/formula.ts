import { addMonths, check, dayNumber, defineFormula, f, parseDate } from 'formulast';
import { span, spanText } from '../_shared/calendar';
import { dayName } from '../_shared/clock';

export default defineFormula({
  title: 'Age from birth date',
  summary:
    'Works out an exact age in years, months, and days, and the time until the next birthday.',
  about:
    'Gives completed years of age on any date, along with the finer breakdown often asked for on forms and for young children. It works for pets, buildings, and anniversaries too. Someone born on February 29 is counted a year older on February 28 in common years. Some legal systems use March 1 instead.',
  tags: [
    'age',
    'how old',
    'birthday',
    'date of birth',
    'exact age',
    'chronological age',
    'anniversary',
    'days old',
    'how old am i',
  ],
  inputs: {
    birth: f.date({ label: 'Date of birth' }),
    on: f.date({ label: 'Age on' }),
  },
  outputs: {
    years: f.integer({ label: 'Age', unit: 'years' }),
    exact: f.text({ label: 'Exact age' }),
    totalMonths: f.integer({ label: 'Total months' }),
    totalWeeks: f.integer({ label: 'Total weeks' }),
    totalDays: f.integer({ label: 'Total days', unit: 'days' }),
    bornOn: f.text({ label: 'Born on a' }),
    nextBirthday: f.optional(f.date({ label: 'Next birthday' })),
    daysToBirthday: f.optional(f.integer({ label: 'Days until next birthday', unit: 'days' })),
    turning: f.optional(f.integer({ label: 'Turning' })),
  },
  compute: ({ birth, on }) => {
    const a = dayNumber(birth);
    const b = dayNumber(on);
    check(b >= a, 'The second date must be on or after the date of birth.', 'on');
    const s = span(birth, on);
    const years = Math.floor(s.months / 12);
    const today = years > 0 && s.months % 12 === 0 && s.days === 0;
    const turning = today ? years : years + 1;
    const next = parseDate(birth).year + turning <= 9999 ? addMonths(birth, turning * 12) : null;
    return {
      years,
      exact: spanText(s.months, s.days),
      totalMonths: s.months,
      totalWeeks: Math.floor((b - a) / 7),
      totalDays: b - a,
      bornOn: dayName(a),
      nextBirthday: next,
      daysToBirthday: next ? dayNumber(next) - b : null,
      turning: next ? turning : null,
    };
  },
  examples: [
    {
      title: 'Age at the start of 2027',
      inputs: { birth: '1990-06-15', on: '2027-01-01' },
      outputs: {
        years: 36,
        exact: '36 years, 6 months, 17 days',
        totalDays: 13349,
        bornOn: 'Friday',
        nextBirthday: '2027-06-15',
        daysToBirthday: 165,
        turning: 37,
      },
    },
    {
      title: 'On a birthday',
      inputs: { birth: '2000-01-01', on: '2027-01-01' },
      outputs: { years: 27, exact: '27 years', daysToBirthday: 0, turning: 27 },
    },
    {
      title: 'The day before a birthday',
      inputs: { birth: '2009-05-20', on: '2027-05-19' },
      outputs: { years: 17, daysToBirthday: 1, turning: 18 },
    },
    {
      title: 'Born on a leap day',
      inputs: { birth: '2004-02-29', on: '2027-02-28' },
      outputs: { years: 23, nextBirthday: '2027-02-28' },
    },
  ],
  refusals: [{ inputs: { birth: '2000-01-02', on: '2000-01-01' }, message: 'on or after' }],
});
