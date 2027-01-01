import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import type { Bump } from './semver';

// Expected values come from the npm semver package, version 7.8.6.
const RANGES = [
  ['^1.2.3', '>=1.2.3 <2.0.0-0', '>=1.2.3 <2.0.0-0'],
  ['^0.2.3', '>=0.2.3 <0.3.0-0', '>=0.2.3 <0.3.0-0'],
  ['^0.0.3', '>=0.0.3 <0.0.4-0', '>=0.0.3 <0.0.4-0'],
  ['^1.2.3-beta.2', '>=1.2.3-beta.2 <2.0.0-0', '>=1.2.3-beta.2 <2.0.0-0'],
  ['^0.0.3-beta', '>=0.0.3-beta <0.0.4-0', '>=0.0.3-beta <0.0.4-0'],
  ['^1.2.x', '>=1.2.0 <2.0.0-0', '>=1.2.0-0 <2.0.0-0'],
  ['^0.0.x', '<0.1.0-0', '<0.1.0-0'],
  ['^0.x', '<1.0.0-0', '<1.0.0-0'],
  ['~1.2.3', '>=1.2.3 <1.3.0-0', '>=1.2.3 <1.3.0-0'],
  ['~1.2', '>=1.2.0 <1.3.0-0', '>=1.2.0-0 <1.3.0-0'],
  ['~1', '>=1.0.0 <2.0.0-0', '>=1.0.0-0 <2.0.0-0'],
  ['~>1.2.3-beta.2', '>=1.2.3-beta.2 <1.3.0-0', '>=1.2.3-beta.2 <1.3.0-0'],
  ['*', '*', '*'],
  ['1.x', '>=1.0.0 <2.0.0-0', '>=1.0.0-0 <2.0.0-0'],
  ['1.2.*', '>=1.2.0 <1.3.0-0', '>=1.2.0-0 <1.3.0-0'],
  ['1', '>=1.0.0 <2.0.0-0', '>=1.0.0-0 <2.0.0-0'],
  ['1.2', '>=1.2.0 <1.3.0-0', '>=1.2.0-0 <1.3.0-0'],
  ['>1.2', '>=1.3.0', '>=1.3.0-0'],
  ['<=1.2', '<1.3.0-0', '<1.3.0-0'],
  ['<1.2.3', '<1.2.3', '<1.2.3'],
  ['>= 1.2.7 <1.3.0', '>=1.2.7 <1.3.0', '>=1.2.7 <1.3.0'],
  ['1.2.3 - 2.3.4', '>=1.2.3 <=2.3.4', '>=1.2.3-0 <2.3.5-0'],
  ['1.2 - 2.3.4', '>=1.2.0 <=2.3.4', '>=1.2.0-0 <2.3.5-0'],
  ['1.2.3 - 2.3', '>=1.2.3 <2.4.0-0', '>=1.2.3-0 <2.4.0-0'],
  ['1.2.3 - 2', '>=1.2.3 <3.0.0-0', '>=1.2.3-0 <3.0.0-0'],
  ['>*', '<0.0.0-0', '<0.0.0-0'],
  ['<0 || ^2', '>=2.0.0 <3.0.0-0', '>=2.0.0-0 <3.0.0-0'],
  ['^1 || *', '*', '*'],
  ['=1.2.3+build', '1.2.3', '1.2.3'],
  ['0.x', '<1.0.0-0', '<1.0.0-0'],
];
const BUMPS: [string, Bump, string, string][] = [
  ['1.2.3', 'major', '', '2.0.0'],
  ['2.0.0-5', 'major', '', '2.0.0'],
  ['2.1.0-5', 'major', '', '3.0.0'],
  ['1.2.0-5', 'minor', '', '1.2.0'],
  ['1.2.1-5', 'minor', '', '1.3.0'],
  ['1.2.0-5', 'patch', '', '1.2.0'],
  ['1.2.3', 'patch', '', '1.2.4'],
  ['1.2.3', 'premajor', '', '2.0.0-0'],
  ['1.2.3-rc.1', 'preminor', 'alpha', '1.3.0-alpha.0'],
  ['1.2.3-rc.1', 'prepatch', '', '1.2.4-0'],
  ['1.2.3', 'prerelease', '', '1.2.4-0'],
  ['1.2.3-beta', 'prerelease', '', '1.2.3-beta.0'],
  ['1.2.3-beta.4', 'prerelease', 'beta', '1.2.3-beta.5'],
  ['1.2.3-beta.4', 'prerelease', 'rc', '1.2.3-rc.0'],
  ['1.2.3-beta.x', 'prerelease', 'beta', '1.2.3-beta.0'],
  ['1.2.3-beta.4+b', 'release', '', '1.2.3'],
];

const status = (versions: string, range: string, includePrerelease = false) =>
  run(formula, { versions, range, includePrerelease }).rows[0].status;

it('expands ranges like npm', () => {
  for (const [range, plain, wide] of RANGES) {
    expect(run(formula, { versions: '1.0.0', range }).expanded, range).toBe(plain);
    expect(
      run(formula, { versions: '1.0.0', range, includePrerelease: true }).expanded,
      range,
    ).toBe(wide);
  }
});

it('bumps like npm', () => {
  for (const [versions, bump, identifier, want] of BUMPS)
    expect(run(formula, { versions, bump, ...(identifier ? { identifier } : {}) }).bumped).toBe(
      want,
    );
});

it('applies the prerelease rule', () => {
  expect(status('1.2.3-alpha.7', '>1.2.3-alpha.3')).toBe('yes');
  expect(status('3.4.5-alpha.9', '>1.2.3-alpha.3')).toBe('pre');
  expect(status('3.4.5-alpha.9', '>1.2.3-alpha.3', true)).toBe('yes');
  expect(status('1.0.0-rc.1', '*')).toBe('pre');
  expect(status('2.0.0-rc.1', '^1.0.0', true)).toBe('no');
  expect(status('1.5.0-rc.1', '^1.0.0 || >1.5.0 <1.5.0-z')).toBe('pre');
});

it('sorts by precedence and uses build only for ties', () => {
  const want = [
    '1.0.0-alpha',
    '1.0.0-alpha.1',
    '1.0.0-alpha.beta',
    '1.0.0-beta',
    '1.0.0-beta.2',
    '1.0.0-beta.11',
    '1.0.0-rc.1',
    '1.0.0',
    '2.0.0',
    '2.1.0',
    '2.1.1',
  ];
  const o = run(formula, { versions: want.slice().reverse().join(', '), includePrerelease: true });
  expect(o.matching).toBe(want.join('\n'));
  const b = run(formula, { versions: 'v1.0.0+b 1.0.0+a', range: '1.0.0' });
  expect(b.matching).toBe('1.0.0+a\n1.0.0+b');
  expect(b.highest).toBe('1.0.0+b');
});

it('agrees with numeric comparison on random releases', () => {
  for (let k = 0; k < 60; k++) {
    const [a, b, c] = [k % 3, (k * 7) % 5, (k * 11) % 4];
    const vs = Array.from({ length: 20 }, (_, j) => [
      (j * 5 + k) % 4,
      (j * 3 + k) % 6,
      (j + k * 2) % 5,
    ]);
    const key = (v: number[]) => v[0] * 100 + v[1] * 10 + v[2];
    const top = a ? (a + 1) * 100 : b ? (b + 1) * 10 : c + 1;
    const want = vs
      .filter((v) => key(v) >= key([a, b, c]) && key(v) < top)
      .sort((x, y) => key(x) - key(y));
    const o = run(formula, {
      versions: vs.map((v) => v.join('.')).join(' '),
      range: `^${a}.${b}.${c}`,
    });
    expect(o.matching).toBe(want.length ? want.map((v) => v.join('.')).join('\n') : null);
  }
});

it('marks bad versions and refuses bad input', () => {
  const o = run(formula, { versions: '1.0.0 01.0.0 1.0 1.0.0-01 1.0.0- 1.0.0+ __proto__' });
  expect(o.invalid).toBe(6);
  for (const range of [
    'latest',
    'github:a/b',
    '>=1, <2',
    'x.2',
    '1.2-beta',
    '^1 ||',
    '==1.0.0',
    '^',
    '1.0.0 - 2.0.0 <3',
  ])
    expect(refusal(formula, { versions: '1.0.0', range }), range).toBeTruthy();
  expect(refusal(formula, { versions: '1.0.0', bump: 'release' })).toContain('already');
  expect(refusal(formula, { versions: '1.0.0', bump: 'prepatch', identifier: '1' })).toContain(
    'letter',
  );
  expect(refusal(formula, { versions: '1.0.0 '.repeat(501) })).toContain('500');
});
