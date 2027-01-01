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
  expect(go('sort v', 'v\n20.5\n1.1234567890123456\n3').rows).toEqual([
    [Number('1.1234567890123456')],
    [3],
    [20.5],
  ]);
  expect(go('derive w = v * 3', '[{"v":0.3333333333333333}]').rows).toEqual([[1 / 3, 1]]);
});
it('keeps long integer IDs unchanged', () => {
  const table = `v\n${IDS.join('\n')}`;
  expect(go('trim\ndedupe', table).rows).toEqual(IDS.map((s) => [s]));
  const json = `[${JSON_IDS.map((s) => `{"v":${s}}`).join(',')}]`;
  expect(go('select v', json).rows).toEqual(JSON_IDS.map((s) => [s]));
  expect(go('fill v with 12345678901234567890.0', 'k,v\n1,').rows[0][1]).toBe(
    '12345678901234567890.0',
  );
});
it('asks for quotes around column names that look like arithmetic', () => {
  const years = '2023,2024\n100,150';
  expect(no('derive growth = 2024 - 2023', years)).toContain('"2024" in quotes');
  expect(go('derive growth = "2024" - "2023"', years).rows[0][2]).toBe(50);
  expect(go('derive growth = "2024" + 2023.0', years).rows[0][2]).toBe(2173);
  expect(no('derive g = 2024-01 * 2', '2024-01\n5')).toContain('quotes');
  expect(no('derive g = net-sales * 2', 'net,sales,net-sales\n5,2,3')).toContain('quotes');
  expect(go('derive g = net - sales', 'net,sales,net-sales\n5,2,3').rows[0][3]).toBe(3);
});
it('fills text columns with text', () => {
  const zips = 'id,zip\n1,02134\n2,90210\n3,';
  expect(go('fill zip with 99999\nsort zip', zips).rows.map((r: any[]) => r[1])).toEqual([
    '02134',
    '90210',
    '99999',
  ]);
  expect(go('fill zip with 00501', 'id,zip\n1,90210\n2,').rows[0][1]).toBe('90210');
  expect(go('split p by - into a, b', 'p\n02134-1\n90210-2').rows[1]).toEqual([
    '90210-2',
    '90210',
    2,
  ]);
});
it('leaves the cell empty when any division by zero is evaluated', () => {
  const ab = 'a,b\n10,0';
  for (const x of [
    'if(a / b > 1, 1, 0)',
    'clamp(a / 0, 0, 10)',
    'a / b != 1',
    'min(a % b, 1)',
    'mod(a, b) > 1',
    'a ÷ b > 1',
    'max(sqrt(0 - a), 1) > 0',
  ]) {
    const o = run(formula, { table: ab, steps: `derive z = ${x}` });
    expect(o.result.rows[0][2]).toBe(null);
    expect(o.notes).toContain('1 row');
  }
  expect(go('derive z = if(b == 0, 0, a / b)', ab).rows[0][2]).toBe(0);
});
it('evaluates every kind of expression', () => {
  const one = (x: string) => go(`derive z = ${x}`, 'a,b\n10,4').rows[0][2];
  expect(one('a + 10%')).toBe(11);
  expect(one('a - 10%')).toBe(9);
  expect(one('50% of a')).toBe(5);
  expect(one('-a + b ^ 2 + a % b + mod(0 - a, 3)')).toBe(10);
  expect(one('a > b and not (b >= a) or a < 0')).toBe(1);
  expect(one('sum(a, b) + avg(a, b) + median(1, 9, 5) + stdev(1, 3) * 0 + log(8, 2)')).toBe(29);
  expect(one('gcd(a, b) + lcm(a, b) + fact(b)')).toBe(46);
});
it('fits several steps on 1000 rows', () => {
  const big = `a,b\n${'1,2\n'.repeat(1000)}`;
  const steps = [0, 1, 2, 3].map((n) => `derive d${n} = round(a * b / 100, 2)`).join('\n');
  expect(go(steps, big).rows[999]).toEqual([1, 2, 0.02, 0.02, 0.02, 0.02]);
  expect(go('sort a\nsort b desc\nsort a desc', big).rows).toHaveLength(1000);
  expect(no('derive a = round(a * b / 100, 2)\n'.repeat(30), big)).toContain('too much work');
});
