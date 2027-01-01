import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

// 2027-01-13 is a Wednesday.
const at = (phrase: string, more = {}) =>
  run(formula, { phrase, reference: '2027-01-13', ...more }).date;

it.each([
  ['today', '2027-01-13'],
  ['Tomorrow', '2027-01-14'],
  ['yesterday', '2027-01-12'],
  ['the day after tomorrow', '2027-01-15'],
  ['in 3 weeks', '2027-02-03'],
  ['10 days ago', '2027-01-03'],
  ['twenty-one days ago', '2026-12-23'],
  ['a fortnight from now', '2027-01-27'],
  ['next friday', '2027-01-15'],
  ['next wednesday', '2027-01-20'],
  ['last monday', '2027-01-11'],
  ['last wednesday', '2027-01-06'],
  ['this monday', '2027-01-11'],
  ['wednesday', '2027-01-13'],
  ['friday next week', '2027-01-22'],
  ['start of month', '2027-01-01'],
  ['end of the week', '2027-01-17'],
  ['beginning of last year', '2026-01-01'],
  ['end of q3 2028', '2028-09-30'],
  ['last day of february 2028', '2028-02-29'],
  ['last monday of may', '2027-05-31'],
  ['last business day of january', '2027-01-29'],
  ['second to last friday of march', '2027-03-19'],
  ['15th of next month', '2027-02-15'],
  ['start of next january', '2028-01-01'],
  ['end of last december', '2026-12-31'],
  ['monday after 2027-03-01', '2027-03-08'],
  ['monday on or after 2027-03-01', '2027-03-01'],
  ['3 days before the end of next month', '2027-02-25'],
  ['today + 1 week - 2 days', '2027-01-18'],
  ['end of the month of 2027-07-04', '2027-07-31'],
  ['march 5', '2027-03-05'],
])('%s is %s', (p, d) => expect(at(p)).toBe(d));

it('honors week settings', () => {
  expect(at('last monday', { nextMeans: 'week' })).toBe('2027-01-04');
  expect(at('coming friday', { nextMeans: 'week' })).toBe('2027-01-15');
  expect(at('start of week', { weekStart: 'sun' })).toBe('2027-01-10');
  expect(at('1 year ago', { reference: '2028-02-29' })).toBe('2027-02-28');
});

it('matches the platform calendar', () => {
  for (let k = 0; k < 300; k += 7) {
    const ref = new Date(Date.UTC(2020, 0, 1 + k * 5));
    const reference = ref.toISOString().slice(0, 10);
    const want = new Date(ref.getTime() + k * 864e5).toISOString().slice(0, 10);
    expect(at(`in ${k} days`, { reference })).toBe(want);
    const end = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, 0));
    expect(at('end of month', { reference })).toBe(end.toISOString().slice(0, 10));
  }
});

it('refuses what it cannot read', () => {
  const no = (phrase: string, reference = '2027-01-13') => refusal(formula, { phrase, reference });
  for (const p of [
    '',
    'soon',
    'in 1.5 weeks',
    '3 days',
    'next week',
    'march',
    'tomorrow 5pm',
    'constructor',
    '2027-02-30',
    'february 30',
  ])
    expect(no(p)).toBeTruthy();
  expect(no('tomorrow', '9999-12-31')).toContain('9999');
  expect(no('1 month ago', '0001-01-15')).toContain('9999');
  expect(no(`${'1 day after '.repeat(10)}today`)).toContain('deeply');
});
