import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { removeDots } from './uri';

// RFC 3986 section 5.4, against http://a/b/c/d;p?q
const RFC: [string, string][] = [
  ['g:h', 'g:h'],
  ['g', 'http://a/b/c/g'],
  ['./g', 'http://a/b/c/g'],
  ['g/', 'http://a/b/c/g/'],
  ['/g', 'http://a/g'],
  ['//g', 'http://g'],
  ['?y', 'http://a/b/c/d;p?y'],
  ['g?y', 'http://a/b/c/g?y'],
  ['#s', 'http://a/b/c/d;p?q#s'],
  ['g#s', 'http://a/b/c/g#s'],
  ['g?y#s', 'http://a/b/c/g?y#s'],
  [';x', 'http://a/b/c/;x'],
  ['g;x', 'http://a/b/c/g;x'],
  ['g;x?y#s', 'http://a/b/c/g;x?y#s'],
  ['', 'http://a/b/c/d;p?q'],
  ['.', 'http://a/b/c/'],
  ['./', 'http://a/b/c/'],
  ['..', 'http://a/b/'],
  ['../', 'http://a/b/'],
  ['../g', 'http://a/b/g'],
  ['../..', 'http://a/'],
  ['../../', 'http://a/'],
  ['../../g', 'http://a/g'],
  ['../../../g', 'http://a/g'],
  ['../../../../g', 'http://a/g'],
  ['/./g', 'http://a/g'],
  ['/../g', 'http://a/g'],
  ['g.', 'http://a/b/c/g.'],
  ['.g', 'http://a/b/c/.g'],
  ['g..', 'http://a/b/c/g..'],
  ['..g', 'http://a/b/c/..g'],
  ['./../g', 'http://a/b/g'],
  ['./g/.', 'http://a/b/c/g/'],
  ['g/./h', 'http://a/b/c/g/h'],
  ['g/../h', 'http://a/b/c/h'],
  ['g;x=1/./y', 'http://a/b/c/g;x=1/y'],
  ['g;x=1/../y', 'http://a/b/c/y'],
  ['g?y/./x', 'http://a/b/c/g?y/./x'],
  ['g?y/../x', 'http://a/b/c/g?y/../x'],
  ['g#s/./x', 'http://a/b/c/g#s/./x'],
  ['g#s/../x', 'http://a/b/c/g#s/../x'],
  ['http:g', 'http:g'],
];

const out = (url: string, more: Record<string, any> = {}) => run(formula, { url, ...more });

describe('url parser', () => {
  it.each(RFC)('resolves "%s"', (url, want) => {
    expect(out(url, { base: 'http://a/b/c/d;p?q' }).result).toBe(want);
  });

  it('removes dot segments as in RFC 3986 5.2.4', () => {
    expect(removeDots('/a/b/c/./../../g')).toBe('/a/g');
    expect(removeDots('mid/content=5/../6')).toBe('mid/6');
    expect(removeDots('../../a/./b/..')).toBe('a/');
  });

  it('merges onto an empty base path', () => {
    expect(out('g', { base: 'http://a' }).result).toBe('http://a/g');
  });

  it.each([
    'http://example.com',
    'http://example.com/',
    'http://example.com:/',
    'http://example.com:80/',
  ])('normalizes %s', (url) =>
    expect(out(url, { normalize: true }).result).toBe('http://example.com/'),
  );

  it('keeps empty delimiters and user info case when normalizing', () => {
    expect(out('HTTP://Bob@EXAMPLE.com/%7e%2f?#', { normalize: true }).result).toBe(
      'http://Bob@example.com/~%2F?#',
    );
    expect(out('http://h/%E2%82%ac%41', { normalize: true }).result).toBe('http://h/%E2%82%ACA');
  });

  it('distinguishes absent from empty', () => {
    const c = out('http://h/?').components;
    expect(c.query).toBe('');
    expect(c.fragment).toBe(null);
    expect(c.port).toBe(null);
  });

  it('parses IPv6 authorities', () => {
    expect(out('ldap://[2001:db8::7]/c=GB?objectClass?one').components.host).toBe('[2001:db8::7]');
    expect(out('http://[::ffff:192.0.2.1]:81').components.port).toBe(81);
    expect(refusal(formula, { url: 'http://[1::2::3]/' })).toContain('IPv6');
  });

  it('decodes query parameters', () => {
    const o = out('http://h/?a=1&a=x%3Dy&flag&__proto__=1&&e=%FF');
    expect(o.components.params).toEqual([
      { name: 'a', value: '1' },
      { name: 'a', value: 'x=y' },
      { name: 'flag', value: null },
      { name: '__proto__', value: '1' },
      { name: 'e', value: '%FF' },
    ]);
    expect(out('http://h/?p=1+2', { plusAsSpace: false }).params[0].value).toBe('1+2');
  });

  it('edits parameters', () => {
    const edits = [
      { action: 'set', name: 'a', value: 'é b' },
      { action: 'add', name: 'c', value: '' },
    ];
    expect(out('http://h/?a=1&b=%7e&a=2', { edits }).result).toBe(
      'http://h/?a=%C3%A9%20b&b=%7e&c=',
    );
    expect(out('http://h/?a=1#f', { edits: [{ action: 'remove', name: 'a' }] }).result).toBe(
      'http://h/#f',
    );
  });

  it('refuses or encodes disallowed characters', () => {
    expect(refusal(formula, { url: 'http://h/?a[]=1' })).toContain('%5B');
    expect(out('http://h/é?a[]=1', { encodeInvalid: true }).result).toBe(
      'http://h/%C3%A9?a%5B%5D=1',
    );
    expect(refusal(formula, { url: 'http://bücher.example/', encodeInvalid: true })).toContain(
      'punycode',
    );
  });

  it('refuses malformed input', () => {
    expect(refusal(formula, { url: 'http://h/%zz' })).toContain('%25');
    expect(refusal(formula, { url: 'http://h:8o/' })).toContain('digits');
    expect(refusal(formula, { url: '1a:b' })).toContain('scheme');
    expect(refusal(formula, { url: 'a', base: '/b' })).toContain('scheme');
    expect(refusal(formula, { url: 'foo:/..//bar', normalize: true })).toContain('//');
    expect(refusal(formula, { url: '' })).toContain('Enter a URL');
  });
});
