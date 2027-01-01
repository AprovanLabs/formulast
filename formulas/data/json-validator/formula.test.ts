import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const go = (source: string, o: object = {}) => run(formula, { source, ...o });
const kinds = (source: string) => go(source).issues.map((i: any) => i.kind);

it('accepts the same syntax as JSON.parse', () => {
  const cases = [
    '0',
    '-0',
    '-0.5e-10',
    '1E+2',
    '"\\u00e9\\/\\b"',
    ' [1, {"a": null}] ',
    'true',
    '01',
    '1.',
    '.5',
    '+1',
    '-',
    '1e',
    '[1,]',
    '{"a":1,}',
    "{'a':1}",
    '{a:1}',
    '[1 2]',
    'NaN',
    'Infinity',
    'tru',
    'nul',
    '"\\x41"',
    '"\\u12"',
    '"a\tb"',
    '"open',
    '[1] 2',
    '// c\n1',
    '\u00a01',
    '{"a" 1}',
    '[',
    '{"a":',
  ];
  for (const c of cases) {
    let ok = true;
    try {
      JSON.parse(c);
    } catch {
      ok = false;
    }
    expect([c, go(c).valid]).toEqual([c, ok]);
  }
});

it('locates syntax errors', () => {
  const o = go('{\r\n"😀": x}');
  expect([o.valid, o.line, o.column, o.output]).toEqual([false, 2, 6, '']);
  expect(go('[1,\n2,\n]').verdict).toBe('Invalid at line 3, column 1');
  expect(go('\ufeff{}').valid).toBe(false);
});

it('finds duplicate keys after unescaping', () => {
  const o = go('{"a/b": {"x": 1, "\\u0078": 2}, "__proto__": 1, "__proto__": 2}');
  expect(o.issues.map((i: any) => [i.kind, i.path])).toEqual([
    ['Duplicate key', '/a~1b/x'],
    ['Duplicate key', '/__proto__'],
  ]);
  expect(go('[{"a":1},{"a":2}]').warnings).toBe(0);
});

it('flags numbers that a double cannot hold', () => {
  expect(kinds('[0.1, 19.90, 1e15, 1.5E-7, 9007199254740991, -9007199254740991, 0e999]')).toEqual(
    [],
  );
  expect(kinds('[9007199254740993, -1e20, 3.14159265358979323846, 1e400, 1e-400]')).toEqual([
    'Unsafe integer',
    'Unsafe integer',
    'Lost precision',
    'Out of range',
    'Out of range',
  ]);
});

it('flags unpaired surrogates only', () => {
  expect(kinds('"\\ud83d\\ude00"')).toEqual([]);
  expect(kinds('["\\ud83d", "\\ude00"]')).toEqual(['Unpaired surrogate', 'Unpaired surrogate']);
});

it('preserves literals and key order', () => {
  const src = '{"b":1.50,"a":[1E2,-0,"\\u0041"],"2":{},"b":[]}';
  expect(go(src, { layout: 'min' }).output).toBe(src);
  expect(go(src, { layout: 'min', sortKeys: true }).output).toBe(
    '{"2":{},"a":[1E2,-0,"\\u0041"],"b":1.50,"b":[]}',
  );
  const plain = '{"a":[1,{"b":null}],"c":"d"}';
  expect(go(plain).output).toBe(JSON.stringify(JSON.parse(plain), null, 2));
  expect(go(plain, { layout: 'four' }).output).toBe(JSON.stringify(JSON.parse(plain), null, 4));
  expect(go(plain, { layout: 'tab' }).output).toBe(JSON.stringify(JSON.parse(plain), null, '\t'));
});

it('bounds depth, warnings, and output size', () => {
  const nest = (n: number) => '['.repeat(n) + ']'.repeat(n);
  expect(go(nest(64)).depth).toBe(64);
  expect(refusal(formula, { source: nest(65) })).toContain('64');
  expect(refusal(formula, { source: ' \n' })).toContain('Enter some JSON');
  const many = go(`[${'1e999,'.repeat(300)}0]`);
  expect([many.warnings, many.issues.length]).toEqual([300, 200]);
  const big = `${'['.repeat(60)}${'1,'.repeat(2000)}1${']'.repeat(60)}`;
  const o = go(big);
  expect(o.output).toBe(big);
  expect(o.note).toContain('minified');
});
