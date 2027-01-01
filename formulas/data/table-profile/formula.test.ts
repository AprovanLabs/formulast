import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const col = (table: string, j = 0, markers = false) =>
  run(formula, { table, markers }).profile.rows[j];

describe('loading', () => {
  it('names empty and repeated headers', () => {
    const o = run(formula, { table: 'a,,A,a_2\n1,2,3,4' });
    expect(o.profile.rows.map((r: any[]) => r[0])).toEqual(['a', 'Column 2', 'A_3', 'a_2']);
    expect(o.notes).toContain('unnamed');
  });
  it('pads short rows, drops empty extras, and refuses filled extras', () => {
    const o = run(formula, { table: 'a,b\n1\n2,3,' });
    expect(o.missingCells).toBe(1);
    expect(o.notes).toContain('1 short row');
    expect(refusal(formula, { table: 'a,b\n1,2,3' })).toContain('Data row 1');
  });
  it('reads quotes, line breaks, CRLF, and a BOM', () => {
    const o = run(formula, { table: '\uFEFFa,b\r\n"x, ""y""\r\nz",1\r\n\r\n' });
    expect(o.rowCount).toBe(1);
    expect(o.profile.rows[0][4]).toBe('x, "y"\r\nz');
  });
  it('prefers tabs', () => {
    expect(run(formula, { table: 'a, b, c\td\n1\t2' }).columnCount).toBe(2);
  });
  it('refuses broken quoting', () => {
    expect(refusal(formula, { table: 'a,b\n"x,1' })).toContain('never closes');
    expect(refusal(formula, { table: 'a,b\n"x"y,1' })).toContain('closing quote');
  });
  it('refuses oversized tables', () => {
    expect(refusal(formula, { table: `a\n${'1\n'.repeat(1001)}` })).toContain('1000');
    expect(refusal(formula, { table: Array(41).fill('a').join(',') })).toContain('40');
    expect(
      refusal(formula, { table: `${Array(10).fill('a').join(',')}\n${'1\n'.repeat(900)}` }),
    ).toContain('cells');
    expect(refusal(formula, { table: 'a'.repeat(81) })).toContain('80');
    expect(refusal(formula, { table: `a\n${'b'.repeat(2001)}` })).toContain('2000');
    expect(refusal(formula, { table: '  ' })).toContain('Enter a table');
  });
  it('reads JSON in written order', () => {
    const o = run(formula, { table: '[{"b":1,"2":[1,{"x":"}"}]},{"__proto__":"q\\\\\\""}]' });
    expect(o.profile.rows.map((r: any[]) => r[0])).toEqual(['b', '2', '__proto__']);
    expect(o.profile.rows[1][4]).toBe('[1,{"x":"}"}]');
    expect(o.notes).toContain('Nested');
  });
  it('refuses unusable JSON', () => {
    for (const t of ['[]', '[1,2]', '[{"a":1},2]', '{"a":1}', '[{}]', '[{"a":1,"a":2}]', '[{"a":'])
      expect(refusal(formula, { table: t })).toBeTruthy();
  });
  it('treats bracketed headers as CSV', () => {
    expect(col('[id],v\n1,2')[0]).toBe('[id]');
  });
});

describe('profile', () => {
  it('infers types', () => {
    expect(col('a\n1\n2')[1]).toBe('integer');
    expect(col('a\n1\n2.5')[1]).toBe('number');
    expect(col('a\nTRUE\nfalse')[1]).toBe('boolean');
    expect(col('a\n2026-02-30')[1]).toBe('text');
    expect(col('a\n2026-02-03\n2026-02-03 10:00').slice(1, 6)).toEqual([
      'datetime',
      0,
      2,
      '2026-02-03',
      '2026-02-03 10:00',
    ]);
    expect(col('a\n12345678901234567')[1]).toBe('text');
    expect(col('a\n1e400')[1]).toBe('text');
    expect(col('a,b\n,1')[1]).toBe('empty');
  });
  it('finds Tukey outliers', () => {
    // Q1 = 3.25, Q3 = 7.75, IQR = 4.5, fences -3.5 and 14.5
    const o = run(formula, { table: 'a\n1\n2\n3\n4\n5\n6\n7\n8\n9\n10' });
    expect(o.outlierCount).toBe(0);
    const p = run(formula, { table: 'a\n10\n11\n12\n13\n14\n100' });
    // Q1 = 11.25, Q3 = 13.75
    expect(p.outliers).toEqual([{ column: 'a', row: 6, value: 100, low: 7.5, high: 17.5 }]);
  });
  it('handles a header alone and prototype names', () => {
    expect(run(formula, { table: 'a,b' }).rowCount).toBe(0);
    expect(col('constructor\n__proto__\n__proto__\ntoString').slice(9)).toEqual(['__proto__', 2]);
  });
  it('stays finite on huge values', () => {
    expect(col('a\n8e14\n-8e14\n8e14\n0')[6]).toBe(2e14);
  });
  it('caps listed duplicates', () => {
    const o = run(formula, { table: `a\n${'1\n'.repeat(500)}` });
    expect(o.duplicateRows).toBe(499);
    expect(o.duplicates).toHaveLength(200);
  });
});

// Long integer IDs in every written form, and the same without the plus sign JSON forbids.
const IDS = [
  '12345678901234567890',
  '12345678901234567891.0',
  '+12345678901234567892',
  '-12345678901234567893',
  '1.2345678901234567894e19',
  '123456789012345678950E-1',
  '9007199254740993',
];
const JSON_IDS = IDS.filter((s) => s[0] !== '+');

describe('long numbers and datetimes', () => {
  it('reads full-precision decimals as numbers', () => {
    const c = col('v\n20.5\n1.1234567890123456\n3');
    expect([c[1], c[4], c[5], c[7]]).toEqual(['number', Number('1.1234567890123456'), 20.5, 3]);
    expect(col('[{"v":0.3333333333333333},{"v":4.0000000000000000}]').slice(4, 6)).toEqual([
      1 / 3,
      4,
    ]);
  });
  it('keeps long integer IDs unchanged', () => {
    for (const s of IDS) expect(col(`v\n${s}`).slice(1, 6)).toEqual(['text', 0, 1, s, s]);
    for (const s of JSON_IDS) expect(col(`[{"v":${s}}]`)[4]).toBe(s);
    expect(col('[{"v":[9007199254740993, "a b"]}]')[4]).toBe('[9007199254740993,"a b"]');
  });
  it('reads datetimes with fractional seconds', () => {
    const c = col('t\n2026-04-01 10:00:00\n2026-04-02 11:00:00.250');
    expect([c[1], c[4], c[5]]).toEqual([
      'datetime',
      '2026-04-01 10:00:00',
      '2026-04-02 11:00:00.250',
    ]);
    const d = col('t\n2026-04-01T10:00:00.000000002\n2026-04-01 10:00:00.000000001\n2026-04-01');
    expect([d[1], d[4], d[5]]).toEqual(['datetime', '2026-04-01', '2026-04-01T10:00:00.000000002']);
    expect(col('t\n2026-04-01T10:00:00.5\n2026-04-01T10:00:00.25')[4]).toBe(
      '2026-04-01T10:00:00.25',
    );
    expect(col('t\n2026-04-01 25:00:00.5')[1]).toBe('text');
  });
  it('compares datetimes with UTC offsets as instants', () => {
    // 08:00Z, 09:00Z, 10:30Z, 07:00Z
    const c = col(
      't\n2026-04-01T10:00:00+02:00\n2026-04-01T09:00:00Z\n2026-04-01T05:30:00.5-0500\n2026-04-01T12:00+05',
    );
    expect([c[1], c[4], c[5]]).toEqual([
      'datetime',
      '2026-04-01T12:00+05',
      '2026-04-01T05:30:00.5-0500',
    ]);
    expect(col('t\n2026-04-01T10:00Z\n2026-04-01T10:00')[1]).toBe('mixed');
    expect(col('t\n2026-04-01T10:00+25:00')[1]).toBe('text');
  });
});

it('counts distinct small integers', () => {
  const ids = Array.from({ length: 999 }, (_, i) => i);
  const c = col(`id\n${ids.join('\n')}\n7`);
  expect(c[3]).toBe(999);
  expect(c.slice(-2)).toEqual([7, 2]);
});
