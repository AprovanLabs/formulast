import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const glob = (patterns: string, paths: string, more = {}) =>
  run(formula, { patterns, paths, ...more }).count === 1;
const ignored = (patterns: string, paths: string, more = {}) =>
  run(formula, { mode: 'gitignore', patterns, paths, ...more }).count === 1;

describe('glob mode', () => {
  // Expected values agree with minimatch.
  it.each([
    ['*.js', 'a.js', true],
    ['*.js', 'x/a.js', false],
    ['**/*.js', 'a.js', true],
    ['**/*.js', 'x/y/a.js', true],
    ['a/**/b', 'a/b', true],
    ['a/**/b', 'a/x/y/b', true],
    ['a/**', 'a', false],
    ['a/**', 'a/b/c', true],
    ['**', 'a/b', true],
    ['?.txt', 'a.txt', true],
    ['[a-c]?', 'bz', true],
    ['[!a]x', 'ax', false],
    ['[^a]x', 'bx', true],
    ['[[:digit:]][[:digit:]]', '42', true],
    ['{a,b{1,2}}.c', 'b2.c', true],
    ['{src,lib/**}/x', 'lib/q/x', true],
    ['\\*', '*', true],
    ['\\*', 'a', false],
    ['*', '.env', false],
    ['.*', '.env', true],
    ['**/x', '.git/x', false],
    ['/etc/*', '/etc/hosts', true],
    ['etc/*', '/etc/hosts', false],
  ])('%s on %s is %s', (p, s, want) => expect(glob(p, s)).toBe(want));

  it('lets a leading ** match absolute paths', () => {
    const o = run(formula, { patterns: '**/*.ts', paths: '/home/me/src/index.ts\nsrc/index.ts' });
    expect(o.count).toBe(2);
    expect(glob('/**/*.ts', 'src/index.ts')).toBe(false);
    expect(glob('**/*.ts', '/home/.git/index.ts')).toBe(false);
  });

  it('handles ten patterns over 500 paths', () => {
    const words = 'test spec mock stub fixture sample demo draft backup temp'.split(' ');
    const paths = Array.from({ length: 500 }, (_, i) => `src/comp${(i / 20) | 0}/file${i}.ts`);
    const patterns = words.map((w) => `**/*${w}*`).join('\n');
    expect(run(formula, { patterns, paths: paths.join('\n') }).count).toBe(0);
    paths[7] = 'src/comp0/my-draft.ts';
    expect(run(formula, { patterns, paths: paths.join('\n') }).results[7].pattern).toBe(
      '**/*draft*',
    );
  });

  it('handles 70 gitignore rules over 500 nested paths', () => {
    const patterns = Array.from({ length: 70 }, (_, i) =>
      i % 3 === 0 ? `*.e${i}` : i % 3 === 1 ? `dir${i}/` : `pkg${i}/out`,
    ).join('\n');
    const paths = Array.from({ length: 500 }, (_, i) => `a${i}/b/c/f${i}.ts`);
    paths[0] = 'x/dir1/c/f.ts';
    paths[1] = 'x/y/z/f.e3';
    paths[2] = 'pkg2/out';
    expect(run(formula, { mode: 'gitignore', patterns, paths: paths.join('\n') }).count).toBe(3);
  });

  it('honors dotfile and case options', () => {
    expect(glob('*', '.env', { dotfiles: true })).toBe(true);
    expect(glob('*.JPG', 'a.jpg', { ignoreCase: true })).toBe(true);
    expect(glob('[A-C]', 'b', { ignoreCase: true })).toBe(true);
  });

  it.each(['+(a|b)', '{1..5}', '[abc', 'a**b', '!a', 'file{', 'a//b', './a', '[z-a]', 'a\\'])(
    'refuses %s',
    (patterns) => expect(refusal(formula, { patterns, paths: 'a' })).toContain('Pattern'),
  );

  it('caps brace expansion and work', () => {
    expect(refusal(formula, { patterns: '{a,b}'.repeat(8), paths: 'a' })).toContain('alternatives');
    expect(glob(`${'*a'.repeat(20)}*b`, `${'a'.repeat(100)}cb`)).toBe(true);
  });
});

describe('gitignore mode', () => {
  // Expected values agree with git check-ignore.
  it.each([
    ['hello.*', 'hello.txt', true],
    ['hello.*', 'a/hello.txt', true],
    ['doc/frotz', 'doc/frotz', true],
    ['doc/frotz', 'a/doc/frotz', false],
    ['frotz/', 'a/frotz/', true],
    ['frotz/', 'frotz', false],
    ['/frotz', 'a/frotz', false],
    ['**/foo', 'x/y/foo', true],
    ['abc/**', 'abc/x/y', true],
    ['abc/**', 'abc', false],
    ['a/**/b', 'a/b', true],
    ['/*\n!/foo\n/foo/*\n!/foo/bar', 'foo/bar', false],
    ['foo/\n!foo/bar', 'foo/bar', true],
    ['!x\nx', 'x', true],
    ['\\#x', '#x', true],
    ['\\!x', '!x', true],
    ['{a,b}', 'a', false],
    ['a**b', 'axxb', true],
    ['x   ', 'x', true],
    ['[]x]', ']', true],
  ])('%s on %s is %s', (p, s, want) => expect(ignored(p, s)).toBe(want));

  it('names the deciding rule', () => {
    const o = run(formula, {
      mode: 'gitignore',
      patterns: '# c\n*.o\n!keep.o',
      paths: 'keep.o\nsub/a.o',
    });
    expect(o.results[0].reason).toBe('Re-included by line 3');
    expect(o.results[1].pattern).toBe('*.o');
  });

  it('handles odd folder names', () => {
    expect(ignored('__proto__/', '__proto__/constructor')).toBe(true);
  });

  it('refuses malformed rules and paths', () => {
    expect(refusal(formula, { mode: 'gitignore', patterns: '# only', paths: 'a' })).toContain(
      'at least one',
    );
    expect(refusal(formula, { mode: 'gitignore', patterns: '[a', paths: 'a' })).toContain('Line 1');
    expect(refusal(formula, { mode: 'gitignore', patterns: 'a', paths: '/a' })).toContain(
      'relative',
    );
  });
});
