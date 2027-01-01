import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('agrees with native matching and replacement', () => {
  const r = seeded(3);
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const patterns = ['a', '(a)|(b)', '(?<x>a+)(b)?', 'a*', '\\b', '^.', '(?<=a)b', '[ab]{1,2}?', ''];
  const templates = ['', '-', '$&$&', '<$1|$2>', '$<x>', '$$', '$`', "$'", '$01$12$0$9', '$<', '$'];
  for (let i = 0; i < 300; i++) {
    const pattern = pick(patterns) || '(?:)';
    const flags = pick(['g', 'gi', 'gm', 'gu', 'gy', '', 'y']);
    const text = Array.from({ length: 12 }, () => pick(['a', 'b', 'A', ' ', '\n', '😀'])).join('');
    const replacement = pick(templates);
    const o = run(formula, { pattern, flags, text, replace: true, replacement });
    expect(o.replaced).toBe(text.replace(new RegExp(pattern, flags), replacement));
    const want = flags.includes('g')
      ? [...text.matchAll(new RegExp(pattern, flags))].map((m) => m.index)
      : [new RegExp(pattern, flags).exec(text)].filter((m) => m).map((m) => m!.index);
    expect(o.matches.map((m: any) => m.start)).toEqual(want);
  }
});

it('reports group positions and unmatched groups', () => {
  const o = run(formula, { pattern: '(?<__proto__>b)(x)?', text: 'abc' });
  expect(o.details[0].groups).toEqual([
    { number: 1, name: '__proto__', value: 'b', start: 1, end: 2 },
    { number: 2, name: null, value: null, start: null, end: null },
  ]);
});

it('steps over whole code points after empty matches in Unicode mode', () => {
  const o = run(formula, { pattern: '(?:)', flags: 'gu', text: '😀' });
  expect(o.matches.map((m: any) => m.start)).toEqual([0, 2]);
});

it('tests samples', () => {
  const base = { pattern: 'a|ab', shouldMatch: ['ab'], shouldNotMatch: [''] };
  expect(run(formula, { ...base, wholeSample: true }).failed).toBe(0);
  expect(run(formula, { pattern: '^b$', flags: 'm', shouldMatch: ['a\nb'] }).passed).toBe(1);
  expect(
    run(formula, { pattern: '^b$', flags: 'm', shouldMatch: ['a\nb'], wholeSample: true }).passed,
  ).toBe(0);
});

it('caps the list but counts every match', () => {
  const o = run(formula, { pattern: 'a', text: 'a'.repeat(1000) });
  expect(o.matchCount).toBe(1000);
  expect(o.matches).toHaveLength(200);
  expect(o.notice).toContain('1000');
});

it('refuses bad patterns, flags, and runaway backtracking', () => {
  expect(refusal(formula, { pattern: '[a', text: 'a' })).toContain('Invalid pattern');
  expect(refusal(formula, { pattern: 'a', flags: 'x', text: 'a' })).toContain('not a flag');
  expect(refusal(formula, { pattern: 'a', flags: 'gg', text: 'a' })).toContain('twice');
  expect(refusal(formula, { pattern: 'a', flags: 'v', text: 'a' })).toContain('not supported');
  expect(refusal(formula, { pattern: 'a' })).toContain('test text');
  expect(refusal(formula, { pattern: '(?:){100000000}', text: 'a' })).toContain('10,000');
  for (const pattern of ['^(a+)+$', '^(a|aa)+$', '^(\\w+\\s?)*$', '(a*)*b'])
    expect(refusal(formula, { pattern, text: `${'a'.repeat(30)}!` })).toContain('backtrack');
  expect(
    refusal(formula, { pattern: 'a', text: 'a'.repeat(5000), replace: true, replacement: '$`' }),
  ).toContain('too long');
});

it('lets ordinary patterns through', () => {
  const text = 'Mail ada@example.com on 2026-01-02, "quoted" <b>bold</b>.\n'.repeat(150);
  for (const pattern of [
    '[\\w.+-]+@[\\w-]+\\.[\\w.]+',
    '"[^"]*"',
    '<[^>]+>',
    '^.*$',
    '(\\w+)@(\\w+)',
    '(?:\\d{1,3}\\.){3}\\d{1,3}',
  ])
    expect(run(formula, { pattern, flags: 'gm', text }).matchCount).toBeGreaterThanOrEqual(0);
  expect(run(formula, { pattern: '^(a+)+$', text: 'aaaa!' }).matchCount).toBe(0);
});

it('runs well-known patterns with nested repeats', () => {
  const semver = String.raw`^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$`;
  const count = (pattern: string, flags: string, text: string) =>
    run(formula, { pattern, flags, text }).matchCount;
  expect(count(semver, '', '1.2.3-alpha.1')).toBe(1);
  expect(count(semver, '', '1.2.3-alpha.1.beta+build.5')).toBe(1);
  expect(count(semver, '', `1.2.3-${'1'.repeat(40)}!`)).toBe(0);
  expect(
    run(formula, { pattern: semver, shouldMatch: ['1.2.3-alpha.1'], wholeSample: true }).passed,
  ).toBe(1);
  const duration = String.raw`^(?:\d+(?:ms|s|m|h|d))+$`;
  expect(count(duration, '', '100ms200s300m400h500d')).toBe(1);
  expect(count(duration, '', '100ms200s300m400h500d!')).toBe(0);

  const section = `## Getting started\n\n${'Install the tools and run the checks before you push. '.repeat(8)}\n\n- one item\n- another item\n\n`;
  const readme = `# Project\n\n${section.repeat(6)}`.slice(0, 2500);
  const headings = String.raw`^#+\s+(.*)$`;
  const want = [...readme.matchAll(new RegExp(headings, 'gm'))].length;
  expect(want).toBeGreaterThan(4);
  expect(count(headings, 'gm', readme)).toBe(want);

  const log = Array.from(
    { length: 75 },
    (_, i) =>
      `127.0.0.${i} - frank [10/Oct/2000:13:55:36 -0700] "GET /apache_pb.gif HTTP/1.0" 200 ${2000 + i}`,
  ).join('\n');
  const line = String.raw`(\d+\.\d+\.\d+\.\d+) .*?\[(.*?)\] "(.*?)" (\d+) (\d+)`;
  expect(count(line, 'g', log)).toBe(75);
  expect(count(line, '', log)).toBe(1);
});

it('still refuses classic catastrophic patterns', () => {
  const a = 'a'.repeat(30);
  for (const [pattern, text] of [
    ['^(a+)+$', `${a}!`],
    ['^(a+)+$', `${a.repeat(100)}!`],
    ['(?:a+)+\\b', `${a}b`],
    ['^([a-zA-Z]+)*$', `${a}1`],
    ['^(a|a?)+$', `${a}!`],
    ['(a+)+$', `${'hello world '.repeat(500)}${a}!`],
  ])
    expect(refusal(formula, { pattern, flags: '', text })).toContain('backtrack');
  expect(refusal(formula, { pattern: '^(a+)+$', shouldNotMatch: ['a', `${a}!`] })).toContain(
    'backtrack',
  );
  expect(
    refusal(formula, { pattern: '(a+)+', shouldNotMatch: [`${a}!`], wholeSample: true }),
  ).toContain('backtrack');
});
