import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const go = (duration: string, timestamp?: string) =>
  run(formula, timestamp ? { duration, timestamp } : { duration });
const form = (r: any, name: string) => r.forms.find((f: any) => f.form === name)?.value;

it.each([
  ['P1D', 'P1D', 86400],
  ['p2w', 'P2W', 1209600],
  ['PT0S', 'PT0S', 0],
  ['-P0D', 'PT0S', 0],
  ['P0.5W', 'P3DT12H', 302400],
  ['P1.25D', 'P1DT6H', 108000],
  ['PT0.1S', 'PT0.1S', 0.1],
  ['PT-6H-3M', '-PT6H3M', -21780],
  ['+PT5M', 'PT5M', 300],
  ['1h 30m', 'PT1H30M', 5400],
  ['2 days, 3 hours and 4 seconds', 'P2DT3H4S', 183604],
  ['1500ms', 'PT1.5S', 1.5],
  ['27:05:09', 'PT27H5M9S', 97509],
  ['-1:30', '-PT1H30M', -5400],
  ['90', 'PT90S', 90],
])('%s', (src, iso, s) => {
  const r = go(src);
  expect(r.iso).toBe(iso);
  expect(r.seconds).toBeCloseTo(s, 6);
});

it('converts and regroups', () => {
  const r = go('PT90061.25S');
  expect(form(r, 'ISO 8601, regrouped')).toBe('P1DT1H1M1.25S');
  expect(form(r, 'Hours:minutes:seconds')).toBe('25:01:01.25');
  expect(go('P1.5Y').iso).toBe('P1Y6M');
  expect(form(go('P18M'), 'ISO 8601, regrouped')).toBe('P1Y6M');
  expect(go('P1M').seconds).toBeNull();
});

it('applies calendar rules', () => {
  // Cases from XML Schema Part 2, appendix E.
  expect(go('P1Y2M', '2000-01-12').result).toBe('2001-03-12');
  expect(go('-P3M', '2000-01-12').result).toBe('1999-10-12');
  expect(go('P1Y', '2000-02-29').result).toBe('2001-02-28');
  expect(go('P1Y1M', '2000-02-29').result).toBe('2001-03-29');
  expect(go('P3D', '2000-10-30').result).toBe('2000-11-02');
  expect(go('-PT1S', '2027-01-01T00:00:00Z').result).toBe('2026-12-31T23:59:59Z');
  expect(go('PT0.75S', '2027-01-01T23:59:59.5').result).toBe('2027-01-02T00:00:00.25');
  expect(go('PT2H', '2027-01-01').result).toBe('2027-01-01T02:00:00');
});

it('agrees with the platform clock', () => {
  for (let i = -50; i < 50; i += 7) {
    const secs = i * 98765;
    const want = new Date(Date.UTC(2027, 5, 15) + secs * 1000).toISOString().slice(0, 19);
    expect(
      go(`PT${Math.abs(secs)}S`.replace(/^/, secs < 0 ? '-' : ''), '2027-06-15T00:00').result,
    ).toBe(want);
  }
});

it('refuses bad input', () => {
  for (const duration of [
    '',
    'P',
    'PT',
    'P1DT',
    'P1D1Y',
    'P1.5DT2H',
    'P1Y-2M',
    'R5/P1D',
    'P0003-06-04T12:30:05',
    'PT0.0000001S',
    'P99999Y',
    '3 fortnights',
    '3 constructor',
    '1:75',
  ])
    expect(refusal(formula, { duration }), duration).toBeTruthy();
  expect(refusal(formula, { duration: 'P1D', timestamp: '9999-12-31' })).toContain('9999');
  expect(refusal(formula, { duration: '-PT1S', timestamp: '0001-01-01T00:00' })).toContain('9999');
  expect(refusal(formula, { duration: 'P1D', timestamp: 'soon' })).toContain('timestamp');
});

it('combines seconds and milliseconds', () => {
  expect(go('1s 500ms').iso).toBe('PT1.5S');
  expect(go('500 milliseconds and 1.25 seconds').iso).toBe('PT1.75S');
  expect(go('-2 min 1 sec 1500 msec').iso).toBe('-PT2M2.5S');
  expect(refusal(formula, { duration: '1s 5ms 6ms' })).toContain('milliseconds are given twice');
  expect(refusal(formula, { duration: '1s 5ms 2s' })).toContain('seconds are given twice');
});
