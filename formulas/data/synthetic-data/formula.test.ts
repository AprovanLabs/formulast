import { mean, stdev } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const gen = (columns: string, rows = 200, seed = 1): any[] =>
  JSON.parse(run(formula, { columns, rows, seed, format: 'json' }).data);

describe('synthetic data', () => {
  it('repeats by seed and keeps columns independent', () => {
    const a = gen('x: int 0..1000\ny: name', 20);
    expect(gen('x: int 0..1000\ny: name', 20)).toEqual(a);
    expect(gen('z: uuid\nx: int 0..1000', 20).map((r) => r.x)).toEqual(a.map((r) => r.x));
    expect(gen('x: int 0..1000', 20, 2).map((r) => r.x)).not.toEqual(a.map((r) => r.x));
  });

  it('stays inside ranges', () => {
    const rows = gen(
      'i: int -3..3\nd: decimal 1.5..2.5\nt: date 2028-02-27..2028-03-01\ns: datetime 2027-05-01 to 2027-05-02',
    );
    expect(new Set(rows.map((r) => r.i))).toEqual(new Set([-3, -2, -1, 0, 1, 2, 3]));
    for (const r of rows) {
      expect(r.d).toBeGreaterThanOrEqual(1.5);
      expect(r.d).toBeLessThanOrEqual(2.5);
      expect(Math.round(r.d * 10) / 10).toBe(r.d);
      expect(r.s).toMatch(/^2027-05-0[12]T\d\d:\d\d:\d\d$/);
    }
    expect([...new Set(rows.map((r) => r.t))].sort()).toEqual([
      '2028-02-27',
      '2028-02-28',
      '2028-02-29',
      '2028-03-01',
    ]);
  });

  it('follows weights, odds, and normal parameters', () => {
    const rows = gen('c: choice a:3 | b:1\nb: bool 25%\ng: normal 100 ± 15', 1000);
    const share = rows.filter((r) => r.c === 'a').length / 1000;
    expect(Math.abs(share - 0.75)).toBeLessThan(0.05);
    expect(Math.abs(rows.filter((r) => r.b).length / 1000 - 0.25)).toBeLessThan(0.05);
    const g = rows.map((r) => r.g);
    expect(Math.abs(mean(g) - 100)).toBeLessThan(2);
    expect(Math.abs(stdev(g) - 15)).toBeLessThan(1.5);
  });

  it('matches unique example.com emails to names', () => {
    const rows = gen('n: name\ne: email', 600);
    expect(new Set(rows.map((r) => r.e)).size).toBe(600);
    for (const r of rows) {
      expect(r.e).toMatch(/^[a-z]+\.[a-z]+\d*@example\.com$/);
      expect(r.e.startsWith(r.n.toLowerCase().replace(' ', '.'))).toBe(true);
    }
    expect(gen('u: uuid', 5)[0].u).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('handles odd names, exact nulls, and lone empty cells', () => {
    const o = run(formula, {
      columns: '__proto__: id\nconstructor: const x',
      rows: 1,
      format: 'json',
    });
    expect(o.data).toBe('[\n  {"__proto__": 1, "constructor": "x"}\n]');
    expect(gen('v: int null 30%', 50).filter((r) => r.v === null)).toHaveLength(15);
    expect(run(formula, { columns: 'v: int null 100%', rows: 2 }).data).toBe('v\n""\n""');
  });

  it('refuses bad specs', () => {
    const no = (columns: string, rows = 5) => refusal(formula, { columns, rows });
    expect(no('')).toContain('at least one column');
    expect(no('just words')).toContain('Line 1');
    expect(no('a: wat')).toContain('unknown type');
    expect(no('a: api_key')).toContain('not generated');
    expect(no('a: id\nA: int')).toContain('Two columns');
    expect(no('a: date 2027-02-30..2027-03-01')).toContain('does not exist');
    expect(no('a: choice')).toContain('list options');
    expect(no('a: choice x:0 | y:0')).toContain('positive weight');
    expect(no('a: int null 150%')).toContain('at most 100%');
    expect(no('a: words 30', 1000)).toContain('50000 characters');
  });
});
