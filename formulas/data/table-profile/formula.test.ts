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
    expect(col('a\n1e100\n-1e100\n1e100\n5')[6]).toBe(2.5e99);
  });
  it('caps listed duplicates', () => {
    const o = run(formula, { table: `a\n${'1\n'.repeat(500)}` });
    expect(o.duplicateRows).toBe(499);
    expect(o.duplicates).toHaveLength(200);
  });
});
