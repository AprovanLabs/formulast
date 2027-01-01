import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const count = (text: string, terms: string, o: Record<string, boolean> = {}) =>
  run(formula, { text, terms, ...o }).total;

function naive(text: string, term: string, whole: boolean, overlap: boolean) {
  const w = (c?: string) => c !== undefined && /[a-z0-9_]/.test(c);
  const out: number[] = [];
  for (let i = 0; i + term.length <= text.length; ) {
    if (text.startsWith(term, i) && !(whole && (w(text[i - 1]) || w(text[i + term.length])))) {
      out.push(i);
      i += overlap ? 1 : term.length;
    } else i++;
  }
  return out;
}

it('agrees with a naive scan', () => {
  const r = seeded(7);
  const gen = (n: number) =>
    Array.from({ length: n }, () => 'aab .($'[Math.floor(r() * 7)]).join('');
  for (let i = 0; i < 300; i++) {
    const text = gen(60);
    const term = gen(1 + (i % 3));
    const wholeWord = i % 2 === 0;
    const overlap = i % 4 < 2;
    const o = run(formula, { text, terms: term, wholeWord, overlap });
    expect(o.locations.map((l: any) => l.offset)).toEqual(naive(text, term, wholeWord, overlap));
  }
});

it('treats regex syntax literally', () => {
  const t = '^$.*+?()[]{}|\\/-';
  expect(count(`x${t}y${t}`, t)).toBe(2);
});

it('folds case without shifting offsets', () => {
  const o = run(formula, { text: 'İ ΟΔΟΣ οδος', terms: 'οδοσ', ignoreCase: true });
  expect(o.locations.map((l: any) => l.offset)).toEqual([2, 7]);
  expect(count('Cat cat', 'cat')).toBe(1);
  expect(count('Cat cat', 'cat', { ignoreCase: true })).toBe(2);
});

it('knows Unicode word characters', () => {
  expect(count('café cafés café_ (café)', 'café', { wholeWord: true })).toBe(2);
});

it('reports lines and code point columns', () => {
  const o = run(formula, { text: '😀x\r\nyx\rx', terms: 'x' });
  expect(o.locations.map((l: any) => [l.line, l.column, l.offset])).toEqual([
    [1, 2, 2],
    [2, 2, 6],
    [3, 1, 8],
  ]);
});

it('keeps full counts past the table limit', () => {
  const o = run(formula, { text: 'a'.repeat(2000), terms: 'a' });
  expect(o.total).toBe(2000);
  expect(o.locations).toHaveLength(500);
  expect(o.notice).toContain('500');
  expect(count('', 'a')).toBe(0);
});

it('handles odd input and refuses excess', () => {
  expect(count('\ud83d😀', '\ud83d')).toBe(1);
  expect(count('__proto__ constructor', '__proto__\nconstructor')).toBe(2);
  expect(refusal(formula, { text: 'a', terms: 'a'.repeat(101) })).toContain('100');
  const many = Array.from({ length: 21 }, (_, i) => `t${i}`).join('\n');
  expect(refusal(formula, { text: 'a', terms: many })).toContain('20 terms');
});
