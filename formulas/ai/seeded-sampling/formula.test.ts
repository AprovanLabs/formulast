import { random } from 'formulast/lib/random';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { apportion, drawDistinct, drawMany } from './sample';

const list = (n: number) => Array.from({ length: n }, (_, i) => `item${i}`).join('\n');

describe('seeded sampling', () => {
  it('repeats with the same seed and changes with another', () => {
    const a = run(formula, { data: list(50), method: 'shuffle', seed: 7 });
    expect(run(formula, { data: list(50), method: 'shuffle', seed: 7 })).toEqual(a);
    expect(run(formula, { data: list(50), method: 'shuffle', seed: 8 }).result).not.toBe(a.result);
  });

  it('shuffles uniformly', () => {
    const hits = [0, 0, 0, 0];
    for (let s = 0; s < 2000; s++)
      hits[run(formula, { data: 'a\nb\nc\nd', method: 'shuffle', seed: s }).picks.sample[0] - 1]++;
    for (const h of hits) expect(Math.abs(h - 500)).toBeLessThan(80);
  });

  it('follows weights with replacement', () => {
    const c = [0, 0, 0, 0];
    for (const i of drawMany(random(3), [1, 0, 3, 6], 20000)) c[i]++;
    expect(c[1]).toBe(0);
    expect(c[0] / 20000).toBeCloseTo(0.1, 1);
    expect(Math.abs(c[2] / 20000 - 0.3)).toBeLessThan(0.015);
    expect(Math.abs(c[3] / 20000 - 0.6)).toBeLessThan(0.015);
  });

  it('matches successive-sampling inclusion odds without replacement', () => {
    // Exact odds for drawing 2 of weights 1, 2, 3 one after another.
    const want = [5 / 12, 11 / 15, 0.85];
    const c = [0, 0, 0];
    const r = random(11);
    for (let t = 0; t < 20000; t++) for (const i of drawDistinct(r, [1, 2, 3, 0], 2)) c[i]++;
    want.forEach((p, i) => {
      expect(Math.abs(c[i] / 20000 - p)).toBeLessThan(0.015);
    });
  });

  it('allocates test rows as scikit-learn does', () => {
    const cases: [number[], number, number[]][] = [
      [[40, 33, 19, 21, 7], 13, [5, 4, 3, 3, 1]],
      [[14, 49], 35, [5, 18]],
      [[32, 38, 58, 45, 39], 31, [10, 12, 18, 14, 12]],
      [[56, 20, 49, 41], 10, [6, 2, 5, 4]],
      [[52, 35, 6], 40, [21, 14, 3]],
      [[51, 14, 9, 52], 10, [5, 2, 1, 5]],
      [[9, 21, 31, 28], 26, [2, 6, 8, 8]],
      [[5, 11], 10, [1, 1]],
      [[30, 59, 49], 49, [15, 29, 24]],
      [[43, 26, 53, 12], 33, [14, 9, 18, 4]],
    ];
    for (const [sizes, pct, want] of cases) {
      const rows = sizes.flatMap((s, g) => Array.from({ length: s }, (_, i) => `${i},g${g}`));
      const o = run(formula, {
        format: 'csv',
        data: `n,g\n${rows.join('\n')}`,
        method: 'split',
        testShare: pct,
        stratifyBy: 'G',
      });
      const got = new Map(o.groups.map((g: any) => [g.group, g.inTest]));
      expect(sizes.map((_, g) => got.get(`g${g}`))).toEqual(want);
    }
  });

  it('keeps a lone member in training when possible', () => {
    expect(apportion([1, 1, 2], 2, random(1), true)[2]).toBeLessThanOrEqual(2);
    expect(apportion([1, 3], 2, random(1), true)).toEqual([0, 2]);
    expect(apportion([1, 1, 1], 2, random(1), true).reduce((a, b) => a + b)).toBe(2);
  });

  it('preserves quoted cells, delimiters, and odd group names', () => {
    const data = 'name;kind\n"a;b";__proto__\n"c ""q""";__proto__\nd;constructor\ne;constructor';
    const o = run(formula, {
      format: 'csv',
      data,
      method: 'split',
      testShare: 50,
      stratifyBy: 'kind',
      keepOrder: true,
    });
    expect(o.groups.map((g: any) => g.group)).toEqual(['__proto__', 'constructor']);
    expect(o.train + o.test).toContain('"a;b";__proto__');
    expect(o.picks.train).toEqual([...o.picks.train].sort());
  });

  it('refuses unusable input', () => {
    expect(refusal(formula, { data: '  \n ' })).toContain('at least one');
    expect(refusal(formula, { format: 'csv', data: 'a,A\n1,2' })).toContain('Two columns');
    expect(refusal(formula, { format: 'csv', data: 'a,b\n1,2,3' })).toContain('3 cells');
    expect(
      refusal(formula, { format: 'csv', data: 'a,w\nx,-1', weightBy: 'w', count: 1 }),
    ).toContain('weight of 0 or more');
    expect(refusal(formula, { format: 'csv', data: 'a,w\nx,0', weightBy: 'w' })).toContain(
      'Every weight',
    );
    expect(refusal(formula, { data: 'a', method: 'split' })).toContain('two rows');
    expect(
      refusal(formula, { data: 'a\nb', method: 'split', testShare: 50, validationShare: 50 }),
    ).toContain('Nothing is left');
    expect(refusal(formula, { data: list(5), method: 'split', stratifyItems: true })).toContain(
      'no groups',
    );
    expect(refusal(formula, { data: 'x'.repeat(1000), method: 'resample', count: 100 })).toContain(
      '50000 characters',
    );
  });
});
