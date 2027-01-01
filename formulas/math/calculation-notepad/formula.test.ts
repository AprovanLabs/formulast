import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const sheet = (notes: string, more = {}) => run(formula, { notes, ...more });
const one = (notes: string) => sheet(notes).lines.at(-1)!;

it.each([
  ['$1,234.50 * 2', 2469, '$2,469.00'],
  ['-$20', -20, '-$20.00'],
  ['1500 JPY', 1500, '¥1,500'],
  ['(1,200 + 300)', 1500, '1,500'],
  ['max(1,200)', 200, '200'],
  ['1.5k + 2 million', 2001500, '2,001,500'],
  ['3 x 4 =', 12, '12'],
  ['0.1 + 0.2', 0.3, '0.3'],
  ['200 - 10%', 180, '180'],
  ['15% of (100 + 100)', 30, '30'],
  ['20% off 80', 64, '64'],
  ['what % of 200 is 50', 0.25, '25%'],
  ['50 is what % of 200', 0.25, '25%'],
  ['0.125 as %', 0.125, '12.5%'],
  ['10% + 5%', 0.15, '15%'],
  ['tax = 8%\n$100 + tax', 108, '$108.00'],
  ['tax = 8%\ntax of 200', 16, '16'],
  ['off_rate = 25%\noff_rate% off 80', 60, '60'],
  ['$90 / $30', 3, '3'],
  ['10\n* 3', 30, '30'],
])('%s', (src, value, result) => {
  const l = one(src);
  expect(l.value).toBeCloseTo(value, 9);
  expect(l.result).toBe(result);
});

it('reads labels, headings, and comments', () => {
  const o = sheet('# Trip\n// nothing\nHotel: 300 // two nights\n"Gas" 45\n5 > 3 ? 1 : 2');
  expect(o.lines.map((l: any) => l.label)).toEqual(['Trip', 'Hotel', 'Gas', null]);
  expect(o.sections[0]).toMatchObject({ section: 'Trip', value: 346, items: 3 });
});

it('keeps totals without double counting', () => {
  const o = sheet('10\n20\ntotal\ntotal + 10%\n\n7\ngrand total\navg');
  expect(o.lines.map((l: any) => l.value)).toEqual([10, 20, 30, 33, 7, 40, 7]);
  expect(o.value).toBe(40);
  expect(o.lead).toBe('Grand total');
});

it('tracks variables and can count them', () => {
  const o = sheet('a = 2\nb = a * 3\na = 5\na + b', { countVariables: true });
  expect(o.value).toBe(24);
  expect(o.variables[0]).toMatchObject({ name: 'a', value: 5, line: 3, uses: 2 });
});

it('formats on request', () => {
  expect(sheet('$5', { style: 'plain' }).result).toBe('5');
  expect(sheet('-5', { style: 'money', currency: 'GBP', places: 0 }).result).toBe('-£5');
  expect(sheet('sin(30)', { angles: 'degrees' }).value).toBeCloseTo(0.5, 12);
});

it('marks bad lines and carries on', () => {
  const o = sheet('$5\n€3\n1/0\n__proto__ = 1\ntotal = 2\ntoString\nline9\nnope += 1');
  expect(o.lines.slice(1).every((l: any) => l.kind === 'error')).toBe(true);
  expect(o.problems).toContain('7 lines skipped');
  expect(o.value).toBe(5);
});

it('refuses sheets with nothing usable', () => {
  expect(refusal(formula, { notes: '# Only a heading' })).toContain('at least one');
  expect(refusal(formula, { notes: '1\n2 +', strict: true })).toContain('Line 2');
  expect(refusal(formula, { notes: '1\n'.repeat(151) })).toContain('150 lines');
  expect(refusal(formula, { notes: '1'.repeat(301) })).toContain('300 characters');
});
