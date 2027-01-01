import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const go = (source: string, o: object = {}) => run(formula, { source, ...o });
const rows = (source: string, o: object = {}) => JSON.parse(go(source, o).output);
const out = (source: string, to: string, o: object = {}) => go(source, { to, ...o }).output;

it('detects each input format', () => {
  const cases: [string, string][] = [
    ['a,b\n1,2', 'CSV'],
    ['"a\tb",c\n1,2', 'CSV'],
    ['a\tb,c\n1\t2', 'TSV'],
    [' [{"a":1}]', 'JSON'],
    ['{"a":1}', 'JSON'],
    ['a | b\n--- | ---\n1 | 2', 'Markdown'],
    ["-- seed\ninsert into t (a) values ('x');", 'SQL INSERT'],
  ];
  for (const [s, want] of cases) expect(go(s).readAs).toBe(want);
});

it('keeps text unless inference is on', () => {
  const s = 'a,b,c,d,e,f\n007,42,-1.5,TRUE,,12345678901234567890';
  expect(rows(s)).toEqual([
    { a: '007', b: '42', c: '-1.5', d: 'TRUE', e: '', f: '12345678901234567890' },
  ]);
  expect(rows(s, { inferTypes: true })).toEqual([
    { a: '007', b: 42, c: -1.5, d: true, e: null, f: '12345678901234567890' },
  ]);
});

it('reads RFC 4180 quoting', () => {
  expect(rows('\ufeffa,b\r\n"x,""y""","l1\r\nl2"\r\n\r\n5" nail,\r\n')).toEqual([
    { a: 'x,"y"', b: 'l1\r\nl2' },
    { a: '5" nail', b: '' },
  ]);
  expect(refusal(formula, { source: 'a\n"open' })).toContain('never closed');
  expect(refusal(formula, { source: 'a\n"x"y' })).toContain('closing quote');
});

it('handles headers and short rows', () => {
  expect(rows('a,a,,a_2\n1,2,3,4')).toEqual([{ a: '1', a_3: '2', column3: '3', a_2: '4' }]);
  expect(rows('1,2\n3,4', { header: false })[0]).toEqual({ column1: '1', column2: '2' });
  const o = go('a,b\n1');
  expect(JSON.parse(o.output)).toEqual([{ a: '1', b: null }]);
  expect(o.note).toContain('padded');
  expect(out('a,b', 'json')).toBe('[]');
});

it('preserves JSON numbers and odd keys', () => {
  const s = '[{"__proto__":12345678901234567890,"2":1.50,"constructor":null}]';
  expect(out(s, 'csv')).toBe('__proto__,2,constructor\n12345678901234567890,1.50,');
  expect(out(s, 'json')).toContain('"__proto__": 12345678901234567890');
  expect(refusal(formula, { source: '[1,2]' })).toContain('not an object');
  expect(refusal(formula, { source: '[{"a":1,"a":2}]' })).toContain('repeats');
});

it('escapes Markdown', () => {
  const s = JSON.stringify([{ h: 'a|b*c\nd' }, { h: ' x ' }]);
  expect(out(s, 'md', { align: false })).toBe(
    '| h |\n| --- |\n| a\\|b\\*c<br>d |\n| &#32;x&#32; |',
  );
  expect(out('name,n\nabcdef,1', 'md')).toBe(
    '| name   | n   |\n| ------ | --- |\n| abcdef | 1   |',
  );
  expect(rows('| a |\n|---|\n| **b** &amp; &#x41;<br/>c |')).toEqual([{ a: '**b** & A\nc' }]);
});

it('writes SQL for each dialect', () => {
  const s = JSON.stringify([{ 'we"ird`': "it's \\", ok: true, n: null }]);
  expect(out(s, 'sql', { tableName: 'app.t' })).toBe(
    'INSERT INTO "app"."t" ("we""ird`", "ok", "n") VALUES\n(\'it\'\'s \\\', TRUE, NULL);',
  );
  expect(out(s, 'sql', { tableName: 't', dialect: 'mysql', perRow: true })).toBe(
    "INSERT INTO `t` (`we\"ird```, `ok`, `n`) VALUES ('it''s \\\\', TRUE, NULL);",
  );
  expect(out(s, 'sql', { dialect: 'sqlite' })).toContain(', 1, NULL);');
  expect(refusal(formula, { source: s, to: 'sql', tableName: 'a..b' })).toContain('table name');
  expect(refusal(formula, { source: 'a,b', to: 'sql' })).toContain('no data rows');
});

it('reads SQL literals and refuses the rest', () => {
  const s =
    "/* c */ INSERT INTO s.[t] (`a`, \"b\") VALUES (+007, .5), (N'x''y', null); INSERT INTO s.t (a,b) VALUES (false, 1.);";
  expect(rows(s)).toEqual([
    { a: 7, b: 0.5 },
    { a: "x'y", b: null },
    { a: false, b: 1 },
  ]);
  const my = "INSERT INTO t (a) VALUES ('it\\'s\\n')";
  expect(rows(my, { backslashes: true })).toEqual([{ a: "it's\n" }]);
  for (const bad of [
    'INSERT INTO t VALUES (1)',
    'INSERT INTO t (a) VALUES (1+2)',
    'INSERT INTO t (a) SELECT 1',
    'INSERT INTO t (a) VALUES (1) ON CONFLICT DO NOTHING',
    'INSERT INTO t (a) VALUES (1); INSERT INTO u (a) VALUES (2)',
    'INSERT INTO t (a, b) VALUES (1)',
  ])
    expect(refusal(formula, { source: bad, from: 'sql' })).toContain('SQL at line');
});

it('round-trips awkward text through every format', () => {
  const data = [
    { k: 'a|b', v: ' pad ', w: 'q\'"`\\*_[x]<br>&amp;~' },
    { k: 'line1\nline2', v: 'tab\there, comma', w: '😀' },
    { k: '007', v: '   ', w: '\\|' },
  ];
  for (const to of ['csv', 'tsv', 'md', 'sql', 'json']) {
    const mid = out(JSON.stringify(data), to);
    expect(rows(mid, { from: to })).toEqual(data);
  }
  const my = out(JSON.stringify(data), 'sql', { dialect: 'mysql' });
  expect(rows(my, { backslashes: true })).toEqual(data);
});

it('enforces limits and trims the preview', () => {
  expect(refusal(formula, { source: '  ' })).toContain('Enter a table');
  expect(refusal(formula, { source: `a\n${'1\n'.repeat(2001)}` })).toContain('2000 rows');
  expect(refusal(formula, { source: Array(101).fill('a').join(',') })).toContain('100 columns');
  const o = go(`a\n${'1\n'.repeat(300)}`);
  expect([o.rowCount, o.table.rows.length]).toEqual([300, 200]);
});
