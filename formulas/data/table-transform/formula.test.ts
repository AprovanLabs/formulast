import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const t = 'id,name,n\n1,ann lee,3\n2,bob,1\n3,cy day,\n2,bob,1';
const go = (steps: string, table = t) => run(formula, { table, steps }).result;
const no = (steps: string, table = t) => refusal(formula, { table, steps });

it('selects, drops, and renames', () => {
  expect(go('select n, id\nrename n to id, id to n').columns).toEqual(['id', 'n']);
  expect(go('drop name').columns).toEqual(['id', 'n']);
  expect(no('drop id, name, n')).toContain('every column');
  expect(no('rename id to n')).toContain('already');
});
it('sorts stably with empty cells last', () => {
  expect(go('sort n').rows.map((r: any[]) => r[0])).toEqual([2, 2, 1, 3]);
  expect(go('sort by n desc').rows.map((r: any[]) => r[0])).toEqual([1, 2, 2, 3]);
  expect(go('sort -id\nlimit 2 offset 1').rows.map((r: any[]) => r[0])).toEqual([2, 2]);
});
it('dedupes and fills', () => {
  expect(go('dedupe').rows).toHaveLength(3);
  expect(go('fill n with 0').rows[2][2]).toBe(0);
});
it('splits', () => {
  expect(go('split name by " " into a, b', 'name\nx y z\nw').rows).toEqual([
    ['x y z', 'x', 'y z'],
    ['w', 'w', null],
  ]);
  expect(go('split name by " "').columns).toEqual(['id', 'name', 'n', 'name_1', 'name_2']);
  expect(go('split p by "," into a, b', 'p;q\n"1,2";3').rows).toEqual([['1,2', 3, 1, 2]]);
});
it('unpivots', () => {
  expect(go('unpivot a, b', 'k,a,b\nx,1,2')).toEqual({
    columns: ['k', 'variable', 'value'],
    rows: [
      ['x', 'a', 1],
      ['x', 'b', 2],
    ],
  });
});
it('derives', () => {
  expect(go('derive d = N * 2').rows.map((r: any[]) => r[3])).toEqual([6, 2, null, 2]);
  expect(go('derive n = n + 1').rows[0]).toEqual([1, 'ann lee', 4]);
  expect(
    go('derive d = max(max, "unit cost") + e + toString', 'max,unit cost,e,toString\n1,5,2,3')
      .rows[0][4],
  ).toBe(10);
  const o = run(formula, { table: 'a\n0\n2', steps: 'derive d = 1 / a' });
  expect(o.result.rows).toEqual([
    [0, null],
    [2, 0.5],
  ]);
  expect(o.notes).toContain('1 row');
  expect(no('derive d = name * 2')).toContain('needs numbers');
  expect(no('derive d = id n')).toContain('operator');
  expect(no('derive d = (id')).toContain('Line 1 (derive)');
});
it('changes case and trims', () => {
  expect(go('trim\ntitle a', 'a,b\n"  o\'neil-smith jr ",1').rows[0][0]).toBe("O'neil-Smith Jr");
  expect(go('upper a\nlower b', 'a,b\nx,Y').rows[0]).toEqual(['X', 'y']);
});
it('names the failing line', () => {
  expect(no('# hi\n\nlimit x')).toMatch(/^Line 3 \(limit\)/);
  expect(no('constructor a')).toContain('unknown step');
  expect(no('# nothing')).toContain('at least one');
  expect(no('trim\n'.repeat(31))).toContain('at most 30');
  expect(no('unpivot id, n', `id,n\n${'1,2\n'.repeat(600)}`)).toContain('1200 rows');
});
