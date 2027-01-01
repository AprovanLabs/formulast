import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { editSimilarity, encoder, indelSimilarity, jaroWinkler, prepare, scratch } from './metrics';

type Metric = 'edit' | 'jaroWinkler' | 'tokenSort' | 'tokenSet';
const score = (queries: string, candidates: string, metric: Metric = 'edit') =>
  run(formula, { queries, candidates, metric, threshold: 0 }).results[0].score;

function table(a: number[], b: number[], lev: boolean) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => (lev ? j : 0));
  for (let i = 1; i <= a.length; i++) {
    const next = [lev ? i : 0];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      next.push(
        lev
          ? Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (same ? 0 : 1))
          : same
            ? row[j - 1] + 1
            : Math.max(row[j], next[j - 1]),
      );
    }
    row = next;
  }
  return row[b.length];
}

function jaro(a: number[], b: number[]) {
  const reach = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const used = new Set<number>();
  const left: number[] = [];
  a.forEach((c, i) => {
    for (let j = Math.max(0, i - reach); j <= Math.min(b.length - 1, i + reach); j++)
      if (b[j] === c && !used.has(j)) {
        used.add(j);
        left.push(c);
        return;
      }
  });
  const m = left.length;
  if (!m) return 0;
  const right = [...used].sort((x, y) => x - y).map((j) => b[j]);
  const t = Math.floor(left.filter((c, i) => c !== right[i]).length / 2);
  const s = (m / a.length + m / b.length + (m - t) / m) / 3;
  let p = 0;
  while (p < 4 && p < a.length && p < b.length && a[p] === b[p]) p++;
  return s > 0.7 ? s + p * 0.1 * (1 - s) : s;
}

describe('metrics', () => {
  it('agree with plain implementations across block sizes', () => {
    const r = seeded(11);
    const w = scratch();
    const gen = (n: number, k: number) => Array.from({ length: n }, () => Math.floor(r() * k));
    for (const n of [1, 2, 7, 31, 32, 33, 34, 63, 64, 65, 96, 100])
      for (const k of [2, 5, 30]) {
        const a = gen(n, k);
        const b = gen(Math.max(1, n - Math.floor(r() * 10)), k);
        const p = prepare(Int32Array.from(a));
        const t = Int32Array.from(b);
        expect(editSimilarity(p, t, w)).toBeCloseTo(1 - table(a, b, true) / n, 12);
        expect(indelSimilarity(p, t, w)).toBeCloseTo((2 * table(a, b, false)) / (n + b.length), 12);
        expect(jaroWinkler(t, p, w)).toBeCloseTo(jaro(b, a), 12);
      }
  });

  it('gives every character its own id', () => {
    const e = encoder();
    const s = e.encode('aж😀ж');
    expect(s.length).toBe(4);
    expect(s[1]).toBe(s[3]);
    expect(e.size()).toBe(258);
  });
});

describe('fuzzy match', () => {
  it('matches published RapidFuzz values', () => {
    expect(score('kitten', 'sitting')).toBeCloseTo(57.142857, 5);
    expect(score('new york mets', 'new york mees', 'tokenSort')).toBeCloseTo(92.3077, 3);
    expect(score('abc def', 'xyz uvw', 'tokenSet')).toBeCloseTo(14.2857, 3);
    expect(score('john smith jr', 'jon smith', 'tokenSet')).toBeCloseTo(81.8182, 3);
    expect(score('a b c', 'b c d', 'tokenSet')).toBeCloseTo(80, 9);
    expect(score('red apple', 'apple apple', 'tokenSet')).toBe(100);
  });

  it('keeps candidate order on ties and limits results', () => {
    const o = run(formula, { queries: 'cat', candidates: 'bat\nrat\nhat', topK: 2 });
    expect(o.results.map((r: { candidate: string }) => r.candidate)).toEqual(['bat', 'rat']);
    expect(o.closest).toBe('bat');
  });

  it('includes scores exactly at the threshold', () => {
    expect(run(formula, { queries: 'abcde', candidates: 'abcxy', threshold: 60 }).matched).toBe(1);
    expect(run(formula, { queries: 'abcde', candidates: 'abcxy', threshold: 61 }).matched).toBe(0);
  });

  it('handles case, accents, and other scripts', () => {
    expect(run(formula, { queries: 'ABC', candidates: 'abc', ignoreCase: false }).missed).toBe(1);
    expect(score('cafe\u0301', 'café')).toBe(100);
    expect(score('Москва', 'москва')).toBe(100);
    expect(score('😀😁', '😀😂')).toBe(50);
    expect(score('!!!', '!!!', 'tokenSet')).toBe(100);
    expect(score('__proto__', 'constructor', 'tokenSet')).toBeLessThan(60);
  });

  it('refuses oversized work', () => {
    expect(refusal(formula, { queries: 'a\n'.repeat(51), candidates: 'a' })).toContain('50');
    expect(
      refusal(formula, {
        queries: `${'a'.repeat(90)}\n`.repeat(20),
        candidates: `${'b'.repeat(90)}\n`.repeat(300),
      }),
    ).toContain('Too many');
  });
});
