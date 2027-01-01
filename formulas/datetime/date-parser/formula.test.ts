import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const one = (dates: string, more = {}) => run(formula, { dates, ...more }).rows[0];

it('reads many spellings of one day', () => {
  for (const s of [
    '2024-02-29',
    '20240229',
    '2024-W09-4',
    '2024W094',
    '2024-060',
    '2024060',
    '29/02/2024',
    '2.29.2024',
    '2024/2/29',
    'Feb 29th, 2024',
    '29th of February 2024',
    '29-Feb-2024',
    '2024 Feb 29',
    'Thursday, February 29, 2024',
  ])
    expect(one(s).iso, s).toBe('2024-02-29');
});

it('agrees with the platform calendar on random dates', () => {
  const lines: string[] = [];
  const want: string[] = [];
  for (let i = 0; i < 200; i++) {
    const d = new Date(Date.UTC(1600, 0, 1) + i * 104729 * 86400 * 0.01 + i * 3600e3);
    const iso = d.toISOString().slice(0, 19);
    lines.push(d.toUTCString());
    want.push(`${iso}Z`);
  }
  expect(run(formula, { dates: lines.join('\n') }).normalized).toBe(want.join('\n'));
});

it('reads times and offsets', () => {
  expect(one('2027-01-05T12:00:00.500-0530').iso).toBe('2027-01-05T12:00:00.5-05:30');
  expect(one('20270105T2359Z').iso).toBe('2027-01-05T23:59:00Z');
  expect(one('202701052359').iso).toBe('2027-01-05T23:59:00');
  expect(one('2027-12-31T24:00').iso).toBe('2028-01-01T00:00:00');
  expect(one('Jan 5 2027 12:15 am').iso).toBe('2027-01-05T00:15:00');
  expect(one('Jan 5 2027 at noon').iso).toBe('2027-01-05T12:00:00');
  expect(one('5 Jan 2027 10:00 EST', { utc: true }).iso).toBe('2027-01-05T15:00:00Z');
  expect(one('2027-W01').iso).toBe('2027-01-04');
});

it('handles ambiguity', () => {
  expect(one('03/04/2027', { order: 'dmy' })).toMatchObject({
    iso: '2027-04-03',
    alternative: '2027-03-04',
  });
  expect(one('05/05/2027').status).toBe('ok');
  expect(one('Thursday 03/04/2027', { order: 'dmy' }).iso).toBe('2027-03-04');
  const mixed = run(formula, { dates: '13/1/2027\n1/13/2027\n2/3/2027', infer: true });
  expect(mixed.orderUsed).toContain('mixes');
  expect(mixed.rows[2]).toMatchObject({ iso: '2027-02-03', status: 'ambiguous' });
  expect(run(formula, { dates: '2/3/2027', infer: true, order: 'none' }).rows[0].status).toBe(
    'unresolved',
  );
});

it('maps two-digit years only when asked', () => {
  expect(one('1/2/68').status).toBe('error');
  expect(one('13/2/68', { century: 'pivot69' }).iso).toBe('2068-02-13');
  expect(one('13/2/69', { century: 'pivot69' }).iso).toBe('1969-02-13');
  expect(one('13 Feb 50 10:00 GMT', { century: 'pivot50' }).iso).toBe('1950-02-13T10:00:00Z');
});

it('reports bad lines in place', () => {
  const bad = [
    '2027-02-29',
    '2027-W53-1',
    '2027-366',
    '0000-01-01',
    '9999-12-31T24:00',
    'Monday, 2027-01-05',
    '2027-01-05T25:00',
    '2027-01-05T23:59:60',
    '2027-01-05 10:00 IST',
    'March 2027',
    '13/13/2027',
    '1700000000',
    'constructor',
    '__proto__ 1 2027',
    'x'.repeat(200),
  ];
  const r = run(formula, { dates: ['2027-01-01', ...bad, '2027-01-02'].join('\n') });
  expect(r.failed).toBe(bad.length);
  expect(r.normalized.split('\n')[bad.length + 1]).toBe('2027-01-02');
  expect(one('0001-01-01T00:30+01:00', { utc: true }).status).toBe('error');
  expect(refusal(formula, { dates: '2027-01-01\n'.repeat(401) })).toContain('400');
});

it('skips RFC 5322 comments', () => {
  const want = '2027-03-04T09:05:07-05:00';
  expect(one('Thu, 04 Mar 2027 09:05:07 -0500 (EST)')).toMatchObject({
    iso: want,
    note: 'RFC 2822',
  });
  for (const s of [
    '(sent) Thu (day), 4 (x) Mar 2027 09 (h) : 05:07 -0500',
    'Thu, 04 Mar 2027 09:05:07 -0500(outer (inner) \\) still)',
    `Thu, 04 Mar 2027 09:05:07 -0500 (${'long comment '.repeat(8)})`,
  ])
    expect(one(s).iso, s).toBe(want);
  expect(one('Thu, 04 Mar 2027 09:05:07 -0500 (EST').note).toContain('not closed');
  expect(one('Thu, 04 Mar 2027 09:05:07 -0500 EST)').status).toBe('error');
  expect(one('Thu, 04 Mar 2027 09:05:07 (EST)').note).toContain('time zone');
  expect(one('2027-03-04T09:00Z (x)').status).toBe('error');
});

it('reads JavaScript date strings', () => {
  expect(one('Thu Mar 04 2027 09:05:07 GMT-0500 (Eastern Standard Time)')).toMatchObject({
    iso: '2027-03-04T09:05:07-05:00',
    note: 'JavaScript date string',
  });
  expect(
    one('Thu Mar 04 2027 09:05:07 GMT+0845 (Australian Central Western Standard Time)').iso,
  ).toBe('2027-03-04T09:05:07+08:45');
  expect(one('Thu Mar 04 2027 09:05:07 GMT+0000 (Coordinated Universal Time)').iso).toBe(
    '2027-03-04T09:05:07Z',
  );
  const d = new Date(Date.UTC(2027, 6, 1, 12));
  expect(one(d.toString(), { utc: true }).iso).toBe('2027-07-01T12:00:00Z');
});

it('uses weekday evidence when inferring the order', () => {
  const r = run(formula, { dates: 'Sat, 03/04/2027\n05/06/2027', infer: true });
  expect(r.rows[1]).toMatchObject({ iso: '2027-06-05', status: 'inferred' });
  expect(r.orderUsed).toContain('inferred from 1 line');
  const wrong = run(formula, { dates: 'Mon 25/12/2027\n05/06/2027', infer: true });
  expect(wrong.rows[0].status).toBe('error');
  expect(wrong.rows[1]).toMatchObject({ iso: '2027-05-06', status: 'ambiguous' });
  expect(wrong.orderUsed).toContain('No line settles');
  expect(one('Mon 03/04/2027', { order: 'none' }).status).toBe('error');
});
