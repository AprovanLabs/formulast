import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import { minimize } from './minimize';

// [expression, second, minterms, equivalent, terms, literals] from sympy.
const cases: [string, string, number[], boolean, number, number][] = [
  [
    '((((c · d) OR (b xnor a)) AND !((a ↓ b))) nor a)',
    'not not ((((c · d) OR (b xnor a)) AND !((a ↓ b))) nor a)',
    [0, 1, 2, 3, 4, 5, 6],
    true,
    3,
    6,
  ],
  ['!(b)', '(c | b)', [0, 1], false, 1, 1],
  ['~(a)', '(((b implies a) ∧ not (b)) * ((a <-> b) ↔ (a || a)))', [0, 1], false, 1, 1],
  ["(c → not (((c ∨ c))'))", "not not (c → not (((c ∨ c))'))", [0, 1], true, 0, 0],
  ['(c nand not (d))', '(((d nor c) ∧ b) != (~(d) + b))', [0, 1, 3, 4, 5, 7], false, 2, 2],
  [
    '((e ∨ (~(d) >> (c ↔ a))) ⊕ c)',
    '(((b xor e) ↑ (c ⊕ d)) ↓ ((b ↓ d) ↑ (b ↔ b)))',
    [0, 1, 2, 3, 4, 8, 9, 10, 11, 12, 17, 18, 19, 25, 26, 27],
    false,
    3,
    7,
  ],
  [
    '((((a ^ a) xnor (a ∨ a)) <=> b) or a)',
    'not not ((((a ^ a) xnor (a ∨ a)) <=> b) or a)',
    [1, 2, 3],
    true,
    2,
    2,
  ],
  [
    '(d == (¬(~(d)) && (not (c) iff (c <=> c))))',
    '(d || ((a nand d) + (b xnor c)))',
    [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14],
    false,
    2,
    2,
  ],
  ['~((((d != c) || c) => ¬(e)))', 'b', [3, 5, 7, 11, 13, 15], false, 2, 4],
  ['e', 'not not e', [1], true, 1, 1],
  [
    '((((a nand a) → (c != a)) + (a iff (b && a))) & (((b ↓ c) ↓ ¬(a)) nand (d xor (b xor d))))',
    '(((d nand a) → !(a)) nand ((a or b) + (a nand c)))',
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    false,
    2,
    2,
  ],
  ['~(((!(c) ↑ (e ^ e)) ↔ b))', 'not ((~(a) nand a))', [0, 1, 2, 3, 8, 9, 10, 11], false, 1, 1],
  [
    '(!((b implies (b nor a))) implies e)',
    'not not (!((b implies (b nor a))) implies e)',
    [0, 1, 3, 4, 5, 7],
    true,
    2,
    2,
  ],
  [
    '((c => ((b && b) -> a)) iff ¬(((d != c) ↓ not (b))))',
    'c',
    [0, 1, 2, 3, 5, 7, 8, 9, 10, 11, 13, 14],
    false,
    4,
    8,
  ],
  ['~(not (!((a && b))))', '(~((a ↑ b)) ↑ b)', [0, 1, 2], true, 2, 2],
  ['(¬(¬((a xor b))) + a)', 'not not (¬(¬((a xor b))) + a)', [1, 2, 3], true, 2, 2],
];

it.each(cases)(
  'agrees with sympy on %s',
  (expression, compare, minterms, equivalent, terms, lits) => {
    const o = run(formula, { expression, compare });
    expect(o.minterms).toEqual(minterms);
    expect(o.equivalent).toBe(equivalent);
    if (terms) {
      expect(o.simplified.split(' OR ')).toHaveLength(terms);
      expect(o.simplified.match(/\b[a-e]\b/g)).toHaveLength(lits);
    }
  },
);

const on = (expression: string) => run(formula, { expression }).minterms;
it('applies the usual precedence', () => {
  expect(on('a or b and c')).toEqual(on('a or (b and c)'));
  expect(on('not a and b')).toEqual(on('(not a) and b'));
  expect(on('a -> b -> c')).toEqual(on('a -> (b -> c)'));
  expect(on('a -> b <-> c')).toEqual(on('(a -> b) <-> c'));
  expect(on('a or b xor c')).toEqual(on('a or (b xor c)'));
});
it('binds NOT tighter than side-by-side terms', () => {
  const same = (expression: string, compare: string) =>
    expect(run(formula, { expression, compare }).equivalent, expression).toBe(true);
  same('!a(b|c)', '!a & (b|c)');
  same('!(a|b)(c|d)', '!(a|b) & (c|d)');
  same('not a [b or c]', '(not a) and (b or c)');
  same("!a'b", "(!a') & b");
  same('!!a(b)', '(!!a) & b');
  same('(a)!b(c)', 'a & !b & c');
  same("a' not b(c)", "a' & !b & c");
  same('a nand (b)(c)', '(a nand b) & c');
  same('(a)(b) nand c', '(a & b) nand c');
  same('a | !b(c) ^ d', 'a | ((!b & c) ^ d)');
  same('(!a(b))c', '(!a & b) & c');
  expect(refusal(formula, { expression: '!a b' })).toContain('Expected an operator');
  expect(refusal(formula, { expression: '(a)!' })).toContain('ends too soon');
  expect(on(`${'(a)'.repeat(100)}`)).toEqual([1]);
});
it('reads generated side-by-side terms as AND', () => {
  let s = 11;
  const pick = <T>(xs: T[]) => {
    s = (s * 48271) % 2147483647;
    return xs[s % xs.length];
  };
  for (let t = 0; t < 150; t++) {
    let loose = '';
    let strict = '';
    const n = 2 + pick([0, 1, 2]);
    for (let j = 0; j < n; j++) {
      const pre = pick(['', '!', '~', 'not ', '!!']);
      const body = pick(['a', 'b', 'c', 'a|b', 'b^c', 'a->c']);
      const post = pick(['', "'"]);
      const term = `${pre}(${body})${post}`;
      const link = j ? pick(['', ' ', '&', '|', '^', ' nand ', '->']) : '';
      loose += link + term;
      strict += `${j && !link.trim() ? '&' : link}(${term})`;
    }
    expect(run(formula, { expression: loose, compare: strict }).equivalent, loose).toBe(true);
  }
});
it('reads many spellings', () => {
  for (const e of ['a and b', 'a && b', 'a & b', 'a*b', 'a ∧ b', 'a·b', '(a)(b)', 'a /\\ b'])
    expect(on(e)).toEqual([3]);
  for (const e of ['a or b', 'a || b', 'a + b', 'a ∨ b', 'a \\/ b'])
    expect(on(e)).toEqual([1, 2, 3]);
  for (const e of ['not a', '!a', '~a', '¬a', "a'"]) expect(on(e)).toEqual([0]);
  for (const e of ['a -> b', 'a => b', 'a ⇒ b', 'a implies b']) expect(on(e)).toEqual([0, 1, 3]);
  for (const e of ['a <-> b', 'a iff b', 'a == b', 'a ≡ b']) expect(on(e)).toEqual([0, 3]);
});
it('round-trips every output style', () => {
  for (const style of ['words', 'symbols', 'code'])
    for (const expression of ['a xor b xor c', 'a or true', 'a and 0', '(a nand b) -> c'])
      run(formula, { expression, style, steps: true });
});
it('handles constants and odd names', () => {
  expect(run(formula, { expression: 'true' }).kind).toBe('tautology');
  expect(run(formula, { expression: '1', compare: '0' }).counterexample).toBe('The only row');
  expect(on('__proto__ and constructor')).toEqual([3]);
});
it('adds intermediate columns', () => {
  expect(run(formula, { expression: '(a or b) and not c', steps: true }).table.columns).toEqual([
    'a',
    'b',
    'c',
    'a|b',
    '!c',
    'Result',
  ]);
});
it('finds a minimum cover of a cyclic core', () => {
  // The classic cyclic chart: six primes, three needed.
  const r = minimize([0, 1, 2, 5, 6, 7], 3);
  expect(r.exact).toBe(true);
  expect(r.terms).toHaveLength(3);
});
it('falls back when the search limit is hit', () => {
  const r = minimize([0, 1, 2, 5, 6, 7], 3, 0);
  expect(r.exact).toBe(false);
  for (const m of [0, 1, 2, 5, 6, 7])
    expect(r.terms.some((t) => (m & t.care) === t.bits)).toBe(true);
});
it('refuses malformed input', () => {
  const no = (expression: string) => refusal(formula, { expression });
  expect(no(' ')).toContain('Enter');
  expect(no('(a and b')).toContain('ends too soon');
  expect(no('a $ b')).toContain('Unexpected');
  expect(no('a and 7')).toContain('not a variable');
  expect(no('('.repeat(200))).toContain('nested');
});
