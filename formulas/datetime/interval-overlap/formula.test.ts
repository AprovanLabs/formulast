import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const day = (i: number) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);

it('agrees with a day-by-day count', () => {
  let seed = 7;
  const rnd = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  for (let k = 0; k < 100; k++) {
    const rs = Array.from({ length: 1 + rnd(8) }, () => {
      const s = rnd(30);
      return [s, s + rnd(8)];
    });
    const count = Array.from(
      { length: 40 },
      (_, t) => rs.filter(([s, e]) => s <= t && t <= e).length,
    );
    const r = run(formula, { ranges: rs.map(([s, e]) => ({ start: day(s), end: day(e) })) });
    expect(r.coveredDays).toBe(count.filter((c) => c > 0).length);
    expect(r.peak).toBe(Math.max(...count));
    expect(r.conflicts.reduce((a: number, c: any) => a + c.length, 0) / 86400).toBe(
      count.filter((c) => c > 1).length,
    );
  }
});

it('treats a shared boundary by the chosen convention', () => {
  const ranges = [
    { start: '2027-01-01', end: '2027-01-05' },
    { start: '2027-01-05', end: '2027-01-08' },
  ];
  expect(run(formula, { ranges }).conflictCount).toBe(1);
  expect(run(formula, { ranges, dateEnds: 'exclusive' }).conflictCount).toBe(0);
});

it('handles nested and identical ranges', () => {
  const r = run(formula, {
    ranges: [
      { name: 'A', start: '2027-01-01', end: '2027-01-31' },
      { name: 'B', start: '2027-01-10', end: '2027-01-12' },
      { name: 'B', start: '2027-01-10', end: '2027-01-12' },
    ],
  });
  expect(r.peak).toBe(3);
  expect(r.merged).toHaveLength(1);
  expect(r.conflicts[0].names).toBe('A, B, B');
});

it('works at the ends of the calendar', () => {
  const r = run(formula, { ranges: [{ start: '9999-12-31', end: '9999-12-31' }] });
  expect(r.coveredDays).toBe(1);
  expect(r.merged[0].end).toBe('9999-12-31');
});

it('refuses bad input', () => {
  const no = (...ranges: [string, string][]) =>
    refusal(formula, { ranges: ranges.map(([start, end]) => ({ start, end })) });
  expect(no(['soon', '2027-01-01'])).toContain('Row 1');
  expect(no(['2027-01-01 10:00', '2027-01-01 10:00'])).toContain('after it starts');
  expect(no(['2027-01-01T10:00Z', '2027-01-01T11:00'])).toContain('offset');
  expect(no(['2027-01-01T10:00:00.5', '2027-01-01T11:00'])).toContain('fractional');
  expect(no(['0001-01-01T00:00+02:00', '0001-01-02T00:00Z'])).toContain('9999');
});

it('accepts timestamps whose fraction is zero', () => {
  const r = run(formula, {
    ranges: [{ start: '2027-01-01T09:00:00.000Z', end: '2027-01-01T10:00:00.000Z' }],
  });
  expect(r.coveredTime).toBe(3600);
  expect(
    refusal(formula, {
      ranges: [{ start: '2027-01-01T09:00:00.001Z', end: '2027-01-01T10:00:00.000Z' }],
    }),
  ).toContain('fractional');
});
