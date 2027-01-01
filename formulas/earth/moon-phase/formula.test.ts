import { addDays, daysBetween } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

// US Naval Observatory phase times, UTC.
const USNO = [
  ['Full moon', '2026-01-03', '10:03'],
  ['Last quarter', '2026-01-10', '15:48'],
  ['New moon', '2026-01-18', '19:52'],
  ['First quarter', '2026-01-26', '04:47'],
  ['Full moon', '2026-02-01', '22:09'],
  ['Last quarter', '2026-02-09', '12:43'],
  ['New moon', '2026-02-17', '12:01'],
  ['First quarter', '2026-02-24', '12:27'],
  ['Full moon', '2026-03-03', '11:38'],
  ['Last quarter', '2026-03-11', '09:38'],
  ['New moon', '2026-03-19', '01:23'],
  ['First quarter', '2026-03-25', '19:18'],
  ['New moon', '1999-12-07', '22:32'],
  ['First quarter', '1999-12-16', '00:50'],
  ['Full moon', '1999-12-22', '17:31'],
  ['Last quarter', '1999-12-29', '14:04'],
  ['New moon', '2000-01-06', '18:14'],
  ['First quarter', '2000-01-14', '13:34'],
  ['Full moon', '2000-01-21', '04:40'],
  ['Last quarter', '2000-01-28', '07:57'],
  ['Last quarter', '1950-06-07', '11:35'],
  ['New moon', '1950-06-15', '15:53'],
  ['First quarter', '1950-06-23', '05:13'],
  ['Full moon', '1950-06-29', '19:58'],
  ['Last quarter', '1950-07-07', '02:53'],
  ['New moon', '1950-07-15', '05:05'],
  ['First quarter', '1950-07-22', '10:50'],
  ['Full moon', '1950-07-29', '04:18'],
];
const minutes = (d: string, t: string) =>
  daysBetween('2000-01-01', d) * 1440 + Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

it('lands within five minutes of USNO', () => {
  for (const [phase, date, time] of USNO) {
    const next = run(formula, { date: addDays(date, -2) }).upcoming[0];
    expect(next.phase).toBe(phase);
    expect(Math.abs(minutes(next.date, next.time) - minutes(date, time))).toBeLessThanOrEqual(5);
  }
});
