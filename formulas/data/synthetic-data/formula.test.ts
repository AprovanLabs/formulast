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

  const summary = (columns: string) => run(formula, { columns, rows: 20 }).schema[0];
  const rule = (spec: string) => summary(`v: ${spec}`).rule;

  it('keeps clock times and ratios in a choice list', () => {
    const o = run(formula, { columns: 'slot: choice 09:00 | 10:30 | 12:00', rows: 3 });
    expect(o.schema[0].rule).toBe('09:00, 10:30, 12:00');
    const seen = new Set(gen('slot: choice 09:00 | 10:30 | 12:00').map((r) => r.slot));
    expect(seen).toEqual(new Set(['09:00', '10:30', '12:00']));
    for (const v of [
      '16:9',
      '1:2.5',
      '9:30',
      '09:30:15',
      '09:30:15.5',
      '2*4',
      'Mon 9:30',
      '9:00-10:30',
      '2027-03-01T09:30',
      'UTC+05:30',
      '9:30 AM',
    ]) {
      expect(rule(`choice ${v} | other`)).toBe(`${v}, other`);
      expect(rule(`choice(${v}, other)`)).toBe(`${v}, other`);
    }
  });

  it('still reads weights next to numbers', () => {
    expect(rule('choice "09:00":3 | \'10:30\':1')).toBe('09:00 75%, 10:30 25%');
    expect(rule('choice 09:00:3 | 16:9:1')).toBe('09:00 75%, 16:9 25%');
    expect(rule('choice 1=3 | 2=1')).toBe('1 75%, 2 25%');
    expect(rule('choice 1:75% | 2:25%')).toBe('1 75%, 2 25%');
    expect(rule('choice tier1:30 | tier2:10')).toBe('tier1 75%, tier2 25%');
    expect(rule('choice tier1:3 | Tier 2:1')).toBe('tier1 75%, Tier 2 25%');
    expect(rule('choice a : 3 | b*1')).toBe('a 75%, b 25%');
    expect(refusal(formula, { columns: 'v: choice a:3 | 2:1' })).toContain('"2":1');
  });

  it('strips only brackets that enclose the settings', () => {
    const o = run(formula, { columns: 'size: choice (none) | small | (other)', rows: 3 });
    expect(o.schema[0].rule).toBe('(none), small, (other)');
    expect(rule('choice ((none) | small | (other))')).toBe('(none), small, (other)');
    expect(rule('choice(a (x), b)')).toBe('a (x), b');
    expect(rule('choice ["a", "b"]')).toBe('a, b');
    expect(rule('choice {a|b}')).toBe('a, b');
    expect(rule('choice (":)" | b)')).toBe(':), b');
    expect(rule('choice (a | b')).toBe('(a, b');
    expect(rule('const (a) or (b)')).toBe('Always (a) or (b)');
    expect(rule('int(1, 5)')).toBe('1 to 5');
    expect(rule('int [1, 5]')).toBe('1 to 5');
  });

  it('honors quotes and null shares around options', () => {
    expect(new Set(gen('v: choice "a, b", c').map((r) => r.v))).toEqual(new Set(['a, b', 'c']));
    expect(rule("choice 'don't' | 'it''s'")).toBe("don't, it's");
    expect(rule("choice '90s | '00s")).toBe("'90s, '00s");
    expect(rule('choice "a" or "b" | c')).toBe('"a" or "b", c');
    expect(rule('const "say ""hi"""')).toBe('Always say "hi"');
    expect(summary('v: choice (a | b null 50%)')).toMatchObject({ rule: 'a, b', nulls: 10 });
    expect(summary('v: choice (a | b) null 50%')).toMatchObject({ rule: 'a, b', nulls: 10 });
    expect(summary('v: choice a, b, null 50%')).toMatchObject({ rule: 'a, b', nulls: 10 });
    expect(summary('v: choice a:1 | null:3')).toMatchObject({ rule: 'a 25%, null 75%', nulls: 0 });
  });

  it('round-trips generated times', () => {
    const pad = (n: number) => String(n).padStart(2, '0');
    for (let h = 0; h < 24; h += 3) {
      const t = [0, 5, 30, 59].map((m) => `${pad(h)}:${pad(m)}`);
      expect(rule(`choice ${t.join(' | ')}`)).toBe(t.join(', '));
      expect(rule(`choice (${t.join(',')})`)).toBe(t.join(', '));
      expect(rule(`choice ${t.map((x) => `"${x}":2`).join('|')}`)).toBe(t.join(', '));
    }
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
