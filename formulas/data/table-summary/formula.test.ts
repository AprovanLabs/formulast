import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const t = 'g,v,s\na,1,x\na,3,y\nb,,x\n,10,z\nb,5,x';
const go = (o: object) => run(formula, { table: t, ...o });
const no = (o: object) => refusal(formula, { table: t, ...o });

describe('summary', () => {
  it('computes every measure', () => {
    const o = go({
      aggregate: 'sum',
      column: 'v',
      more: ['count', 'mean', 'median', 'min', 'max', 'distinct'].map((aggregate) => ({
        aggregate,
        column: 'v',
      })),
    });
    expect(o.result.rows).toEqual([[19, 4, 4.75, 4, 1, 10, 4]]);
    expect(o.overall).toBe(19);
  });
  it('groups empty keys last', () => {
    expect(go({ groupBy: 'g' }).result.rows).toEqual([
      ['a', 2],
      ['b', 2],
      [null, 1],
    ]);
  });
  it('handles groups without values', () => {
    const o = run(formula, {
      table: 'g,v\na,\nb,2',
      groupBy: 'g',
      aggregate: 'sum',
      column: 'v',
      more: [{ aggregate: 'mean', column: 'v' }],
    });
    expect(o.result.rows).toEqual([
      ['a', 0, null],
      ['b', 2, 2],
    ]);
  });
  it('orders groups', () => {
    expect(go({ groupBy: 's', sort: 'largest' }).result.rows[0]).toEqual(['x', 3]);
    expect(go({ groupBy: 's', sort: 'smallest' }).result.rows[2]).toEqual(['x', 3]);
    expect(go({ groupBy: 'g', sort: 'seen' }).result.rows[1][0]).toBe('b');
  });
  it('pivots', () => {
    const o = go({ groupBy: 'g', pivot: 's' });
    expect(o.result.columns).toEqual(['g', 'x', 'y', 'z']);
    expect(o.result.rows[0]).toEqual(['a', 1, 1, 0]);
    expect(go({ pivot: 's', filter: 's = none' }).result.rows).toEqual([]);
  });
  it('keeps result names unique', () => {
    const o = run(formula, { table: 'count,x\ncount,1', groupBy: 'count' });
    expect(o.result.columns).toEqual(['count', 'count_2']);
  });
  it('refuses bad measures', () => {
    expect(no({ aggregate: 'sum' })).toContain('Name the column');
    expect(no({ aggregate: 'mean', column: 's' })).toContain('needs numbers');
    expect(refusal(formula, { table: 'v\n1\nx', aggregate: 'max', column: 'v' })).toContain(
      'mixes',
    );
    expect(no({ groupBy: 'g', pivot: 'G' })).toContain('already');
    expect(no({ groupBy: 'g,g' })).toContain('twice');
  });
});

describe('filters', () => {
  const n = (filter: string) => go({ filter }).rowsUsed;
  it('applies operators', () => {
    expect(n('v >= 3')).toBe(3);
    expect(n('v != 3')).toBe(3);
    expect(n('v is empty')).toBe(1);
    expect(n('g is not empty and s in (x, z)')).toBe(3);
    expect(n('s not in (x)')).toBe(2);
    expect(n('g = a or g = b and v > 4')).toBe(3);
    expect(n('s contains y or s starts with z')).toBe(2);
    expect(n('s not contains x')).toBe(2);
    expect(n('v = 3.0')).toBe(1);
  });
  it('reads names with spaces and quoted values', () => {
    const o = run(formula, {
      table: 'unit price,who\n5,rock and roll\n9,x',
      filter: 'unit price < 6 and who = "rock and roll"',
    });
    expect(o.rowsUsed).toBe(1);
  });
  it('refuses what it cannot read', () => {
    for (const f of [
      'v',
      'v >',
      'v > abc',
      'nope = 1',
      'v in 1',
      'v = 1 and',
      's like x',
      'v is empty now',
      's = "x',
    ])
      expect(no({ filter: f })).toBeTruthy();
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

describe('long numbers', () => {
  it('reads full-precision decimals as numbers', () => {
    const table = 'v\n9.123456789012345\n10.123456789012345';
    expect(go({ table, aggregate: 'max', column: 'v' }).result.rows).toEqual([
      [Number('10.123456789012345')],
    ]);
    const json = '[{"v":9.123456789012345},{"v":10.123456789012345}]';
    expect(go({ table: json, aggregate: 'max', column: 'v' }).overall).toBe(
      Number('10.123456789012345'),
    );
    const third = 'v\n0.3333333333333333\n0.3333333333333333';
    expect(go({ table: third, aggregate: 'sum', column: 'v' }).overall).toBe(2 / 3);
  });
  it('keeps long integer IDs unchanged', () => {
    const table = `v\n${IDS.join('\n')}`;
    const keys = (t: string) => go({ table: t, groupBy: 'v', sort: 'seen' }).result.rows;
    expect(keys(table)).toEqual(IDS.map((s) => [s, 1]));
    expect(keys(`[${JSON_IDS.map((s) => `{"v":${s}}`).join(',')}]`)).toEqual(
      JSON_IDS.map((s) => [s, 1]),
    );
    expect(go({ table, filter: 'v = 12345678901234567891.0' }).rowsUsed).toBe(1);
  });
});

it('counts and filters distinct small integers', () => {
  const table = `id\n${Array.from({ length: 1000 }, (_, i) => i % 800).join('\n')}`;
  expect(run(formula, { table, aggregate: 'distinct', column: 'id' }).overall).toBe(800);
  expect(run(formula, { table, filter: 'id in (1, 2, 900)' }).rowsUsed).toBe(4);
});
