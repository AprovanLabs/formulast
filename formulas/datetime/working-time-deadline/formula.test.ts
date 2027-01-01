import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const go = (x: Record<string, any>) => run(formula, x);
// 2027-03-05 is a Friday.

it('stops at closing time and resumes at opening', () => {
  expect(go({ start: '2027-03-05T09:00', hours: 8 }).deadline).toBe('2027-03-05T17:00');
  expect(go({ start: '2027-03-05T09:00', hours: 481 / 60 }).deadline).toBe('2027-03-08T09:01');
  expect(go({ start: '2027-03-06T12:00', hours: 1 }).deadline).toBe('2027-03-08T10:00');
  expect(go({ mode: 'subtract', start: '2027-03-08T17:00', hours: 8 }).deadline).toBe(
    '2027-03-08T09:00',
  );
  expect(go({ start: '2027-03-06T12:00', hours: 0 }).deadline).toBe('2027-03-06T12:00');
});

it('round-trips long spans with holidays', () => {
  const base = {
    holidays: ['2027-05-31', '2027-07-05', '2027-12-24'],
    breakStart: '12:00',
    breakEnd: '12:30',
  };
  for (const h of [1, 37, 500, 2500]) {
    const start = '2027-03-03T10:15';
    const end = go({ ...base, start, hours: h }).deadline;
    expect(go({ ...base, mode: 'between', start, end }).worked).toBe(h);
    expect(go({ ...base, mode: 'subtract', start: end, hours: h }).deadline).toBe(start);
  }
});

it('matches a brute-force count over a year', () => {
  let days = 0;
  for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 864e5) {
    const w = new Date(t).getUTCDay();
    if (w !== 0 && w !== 6) days++;
  }
  const r = go({ mode: 'between', start: '2027-01-01T00:00', end: '2028-01-01T00:00' });
  expect(r.worked).toBe(days * 8);
  expect(r.schedule).toHaveLength(100);
  expect(r.note).toContain('first 100');
});

it('counts working days', () => {
  const d = (start: string, more = {}) => go({ unit: 'days', days: 1, start, ...more }).deadline;
  expect(d('2027-03-05T10:00')).toBe('2027-03-08T10:00');
  expect(d('2027-03-05T07:00')).toBe('2027-03-08T09:00');
  expect(d('2027-03-06T10:00')).toBe('2027-03-09T09:00');
  expect(d('2027-03-08T10:00', { mode: 'subtract' })).toBe('2027-03-05T10:00');
  expect(d('2027-03-05T12:30', { breakStart: '12:00', breakEnd: '13:00' })).toBe(
    '2027-03-08T13:00',
  );
});

it('handles round-the-clock and custom weeks', () => {
  const r = go({
    start: '2027-03-05T20:00',
    hours: 4,
    opens: '00:00',
    closes: '00:00',
    week: 'all',
  });
  expect(r.deadline).toBe('2027-03-06T00:00');
  expect(r.schedule[0].to).toBe('24:00');
  expect(
    go({ start: '2027-03-08T10:00', hours: 1, week: 'custom', customDays: 'Sat-Sun' }).deadline,
  ).toBe('2027-03-13T10:00');
});

it('refuses bad input', () => {
  const no = (x: Record<string, any>) => refusal(formula, { start: '2027-03-05T10:00', ...x });
  expect(no({})).toContain('working hours');
  expect(no({ hours: 1, breakStart: '12:00' })).toContain('break');
  expect(no({ hours: 1, breakStart: '08:00', breakEnd: '10:00' })).toContain('inside');
  expect(no({ hours: 1, week: 'custom', customDays: 'constructor' })).toContain('weekday');
  expect(no({ start: '9999-12-31T16:00', hours: 2 })).toContain('9999');
  expect(no({ start: '0001-01-01T10:00', hours: 2, mode: 'subtract' })).toContain('9999');
});

it('reports working time in hours', () => {
  const r = go({ unit: 'days', days: 3, start: '2027-03-04T15:00' });
  expect(r.worked).toBe(24);
  expect(r.inDays).toBe(3);
  expect(r.schedule.map((d: any) => d.time)).toEqual([2, 8, 8, 6]);
  const b = go({ mode: 'between', start: '2027-01-04T09:00', end: '2027-02-22T14:30' });
  expect(b.worked).toBe(285.5);
  const full = go({
    start: '2027-03-05T00:00',
    hours: 24,
    opens: '00:00',
    closes: '00:00',
  });
  expect(full.schedule[0].time).toBe(24);
});
