import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { balance: 1000, start: '2027-01-01', days: 90 };
const dates = (repeats: string, date: string, extra = {}) =>
  run(formula, { ...base, ...extra, bills: [{ name: 'B', amount: 10, repeats, date }] }).events.map(
    (e: any) => e.day,
  );

it('clamps month ends and keeps the anchor day', () => {
  expect(dates('monthly', '2026-08-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
});

it('pairs twice-monthly dates', () => {
  expect(dates('semimonthly', '2027-01-20')).toEqual([
    '2027-01-20',
    '2027-02-05',
    '2027-02-20',
    '2027-03-05',
    '2027-03-20',
  ]);
  expect(dates('semimonthly', '2027-02-28', { pairing: 'monthEnd' })).toEqual([
    '2027-02-28',
    '2027-03-15',
    '2027-03-31',
  ]);
});

it('projects weekly and yearly dates from the past', () => {
  expect(dates('biweekly', '2026-12-25', { days: 30 })).toEqual(['2027-01-08', '2027-01-22']);
  expect(dates('yearly', '2020-02-29')).toEqual(['2027-02-28']);
  expect(dates('once', '2026-12-31')).toEqual([]);
});

it('moves weekend dates across the edges of the range', () => {
  // 2027-01-02 is a Saturday.
  expect(dates('once', '2027-01-02', { start: '2027-01-04', weekends: 'after' })).toEqual([
    '2027-01-04',
  ]);
  expect(dates('once', '2027-01-02', { start: '2027-01-02', weekends: 'before' })).toEqual([]);
});

it('keeps cents exact and takes the earliest low', () => {
  const o = run(formula, {
    balance: 0.3,
    start: '2027-01-01',
    days: 7,
    bills: [
      { name: '__proto__', amount: 0.1, repeats: 'once', date: '2027-01-02' },
      { name: 'constructor', amount: 0.2, repeats: 'once', date: '2027-01-03' },
    ],
  });
  expect(o.lowest).toBe(0);
  expect(o.lowestOn).toBe('2027-01-03');
  expect(o.daysBelow).toBe(0);
});

it('refuses bad input', () => {
  const b = { name: 'Rent', amount: 5, repeats: 'weekly', date: '2027-01-01' };
  expect(refusal(formula, { ...base, bills: [{ ...b, name: ' ' }] })).toContain('name');
  expect(refusal(formula, { ...base, bills: [b, { ...b, name: 'RENT' }] })).toContain('twice');
  expect(refusal(formula, { ...base, start: '9999-12-01', bills: [b] })).toContain('2199');
  const many = Array.from({ length: 25 }, (_, i) => ({ ...b, name: `b${i}` }));
  expect(refusal(formula, { ...base, days: 366, bills: many })).toContain('1,000');
});
