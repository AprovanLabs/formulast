import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const go = (before: string, after: string, o: object = {}) =>
  run(formula, { before, after, keys: 'k', ...o });

it('finds no differences in equal tables', () => {
  const o = go('k,v\n1,5\n2,x', '[{"v":5.0,"K":1},{"K":2,"v":"x"}]');
  expect(o.differences).toBe(0);
  expect(o.unchangedCount).toBe(2);
});
it('applies tolerance inclusively and only to values', () => {
  expect(go('k,v\n1,1.1', 'k,v\n1,1.2', { tolerance: 0.1 }).differences).toBe(0);
  expect(go('k,v\n1,1.1', 'k,v\n1,1.25', { tolerance: 0.1 }).cellsChanged).toBe(1);
  expect(go('k,v\n1,1', 'k,v\n1.05,1', { tolerance: 0.1 }).differences).toBe(2);
});
it('ignores case and whitespace on request', () => {
  const [a, b] = ['k,v\nAb,one two', 'k,v\nab, One   Two '];
  expect(go(a, b).addedCount).toBe(1);
  expect(go(a, b, { ignoreCase: true }).changedCount).toBe(1);
  expect(go(a, b, { ignoreCase: true, ignoreSpace: true }).differences).toBe(0);
});
it('pairs repeated and empty keys in order', () => {
  const o = go('k,v\n1,a\n1,b\n1,c\n,d', 'k,v\n1,a\n1,z\n,d');
  expect([o.removedCount, o.changedCount, o.unchangedCount]).toEqual([1, 1, 2]);
  expect(o.removed.rows).toEqual([[1, 'c']]);
});
it('reports empty cells as changes', () => {
  expect(go('k,v\n1,', 'k,v\n1,3').changes.rows).toEqual([[1, 'v', null, 3, null]]);
});
it('limits the compared columns', () => {
  expect(go('k,a,b\n1,2,3', 'k,a,b\n1,2,4', { compare: 'a' }).differences).toBe(0);
  expect(
    refusal(formula, { before: 'k,a\n1,2', after: 'k\n1', keys: 'k', compare: 'a' }),
  ).toContain('no column');
});
it('avoids clashing output names and caps the list', () => {
  expect(go('column,v\n1,2', 'column,v\n1,3', { keys: 'column' }).changes.columns[1]).toBe(
    'column_2',
  );
  const mk = (v: number) =>
    `k,a,b\n${Array.from({ length: 600 }, (_, i) => `${i},${v},${v}`).join('\n')}`;
  const o = go(mk(1), mk(2));
  expect(o.cellsChanged).toBe(1200);
  expect(o.changes.rows).toHaveLength(1000);
  expect(o.notes).toContain('first 1000');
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

it('reads full-precision decimals as numbers', () => {
  expect(go('k,v\n1,0.3333333333333333', 'k,v\n1,0.3333', { tolerance: 0.001 }).differences).toBe(
    0,
  );
  const o = go('k,v\n1,1.1234567890123456', '[{"k":1,"v":2.1234567890123456}]');
  expect(o.changes.rows).toEqual([
    [1, 'v', Number('1.1234567890123456'), Number('2.1234567890123456'), 1],
  ]);
});
it('keeps long integer IDs unchanged', () => {
  const table = `k,v\n${IDS.map((s) => `${s},${s}`).join('\n')}`;
  const after = `k,v\n${IDS.map((s) => `${s},x`).join('\n')}`;
  expect(go(table, after, { tolerance: 5 }).changes.rows).toEqual(
    IDS.map((s) => [s, 'v', s, 'x', null]),
  );
  const json = `[${JSON_IDS.map((s) => `{"k":${s},"v":${s}}`).join(',')}]`;
  expect(go(json, after).changes.rows).toEqual(JSON_IDS.map((s) => [s, 'v', s, 'x', null]));
  expect(go('k,v\n1,9007199254740993', 'k,v\n1,9007199254740992').cellsChanged).toBe(1);
});
