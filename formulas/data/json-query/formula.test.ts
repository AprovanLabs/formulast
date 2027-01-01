import type { Json } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const q = (data: Json, query: string) => run(formula, { data, query });
const v = (data: Json, query: string) => q(data, query).values;

// RFC 9535 section 1.5.
const store: Json = {
  store: {
    book: [
      { category: 'reference', author: 'Nigel Rees', title: 'Sayings of the Century', price: 8.95 },
      { category: 'fiction', author: 'Evelyn Waugh', title: 'Sword of Honour', price: 12.99 },
      {
        category: 'fiction',
        author: 'Herman Melville',
        title: 'Moby Dick',
        isbn: '0-553-21311-3',
        price: 8.99,
      },
      {
        category: 'fiction',
        author: 'J. R. R. Tolkien',
        title: 'The Lord of the Rings',
        isbn: '0-395-19395-8',
        price: 22.99,
      },
    ],
    bicycle: { color: 'red', price: 19.95 },
  },
};

it('answers the RFC 9535 bookstore queries', () => {
  expect(v(store, '$.store.book[*].author')).toHaveLength(4);
  expect(v(store, '$..author')).toEqual(v(store, '$.store.book[*].author'));
  expect(v(store, '$.store.*')).toHaveLength(2);
  expect(v(store, '$.store..price')).toEqual([8.95, 12.99, 8.99, 22.99, 19.95]);
  expect(v(store, '$..book[2].title')).toEqual(['Moby Dick']);
  expect(v(store, '$..book[2].publisher')).toEqual([]);
  expect(v(store, '$..book[-1].title')).toEqual(['The Lord of the Rings']);
  expect(v(store, '$..book[0,1]')).toEqual(v(store, '$..book[:2]'));
  expect(v(store, '$..book[?@.isbn]')).toHaveLength(2);
  expect(v(store, '$..book[?@.price<10].price')).toEqual([8.95, 8.99]);
  expect(v(store, '$..*')).toHaveLength(27);
});

it('follows the RFC slice examples', () => {
  const a = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  expect(v(a, '$[1:3]')).toEqual(['b', 'c']);
  expect(v(a, '$[5:]')).toEqual(['f', 'g']);
  expect(v(a, '$[1:5:2]')).toEqual(['b', 'd']);
  expect(v(a, '$[5:1:-2]')).toEqual(['f', 'd']);
  expect(v(a, '$[::-1]')).toEqual([...a].reverse());
  expect(v(a, '$[::0]')).toEqual([]);
  expect(v(a, '$[-2, 0, 0, 99]')).toEqual(['f', 'a', 'a']);
});

it('follows the RFC filter examples', () => {
  const d = {
    a: [3, 5, 1, 2, 4, 6, { b: 'j' }, { b: 'k' }, { b: {} }, { b: 'kilo' }],
    o: { p: 1, q: 2, r: 3, s: 5, t: { u: 6 } },
    e: 'f',
  };
  expect(v(d, "$.a[?@.b == 'kilo']")).toEqual([{ b: 'kilo' }]);
  expect(v(d, '$.a[?@>3.5]')).toEqual([5, 4, 6]);
  expect(v(d, '$.a[?@.b]')).toHaveLength(4);
  expect(v(d, '$[?@.*]')).toHaveLength(2);
  expect(v(d, '$[?@[?@.b]]')).toEqual([d.a]);
  expect(v(d, '$.o[?@<3, ?@<3]')).toEqual([1, 2, 1, 2]);
  expect(v(d, '$.a[?@<2 || @.b == "k"]')).toEqual([1, { b: 'k' }]);
  expect(v(d, '$.a[?match(@.b, "[jk]")]')).toHaveLength(2);
  expect(v(d, '$.a[?search(@.b, "[jk]")]')).toHaveLength(3);
  expect(v(d, '$.o[?@>1 && @<4]')).toEqual([2, 3]);
  expect(v(d, '$.o[?@.u || @.x]')).toEqual([{ u: 6 }]);
  expect(v(d, '$.a[?@.b == $.x]')).toHaveLength(6);
  expect(v(d, '$.a[?@ == @]')).toHaveLength(10);
  expect(v(d, '$.a[?!(@.b) && @ >= 5]')).toEqual([5, 6]);
});

it('supports the standard functions', () => {
  const d = [[1, 2], 'abc', { a: 1 }, 7];
  expect(v(d, '$[?length(@) > 1]')).toEqual([[1, 2], 'abc']);
  expect(v(['😀'], '$[?length(@) == 1]')).toHaveLength(1);
  expect(v(d, '$[?count(@.*) == 2]')).toEqual([[1, 2]]);
  expect(v(d, '$[?value(@..a) == 1]')).toEqual([{ a: 1 }]);
  expect(v(['Été', '123'], "$[?match(@, '\\\\p{L}+')]")).toEqual(['Été']);
  const bad = q(['1'], "$[?match(@, '\\\\d')]");
  expect(bad.count).toBe(0);
  expect(bad.note).toBeTruthy();
});

it('normalizes paths', () => {
  const d = { "j'": 1, 'k"': 2, 'a\\b': 3, '\u000b': 4, ' ': 5 };
  expect(q(d, '$.*').paths).toEqual([
    "$['j\\'']",
    `$['k"']`,
    "$['a\\\\b']",
    "$['\\u000b']",
    "$[' ']",
  ]);
  expect(v({}, '$.toString')).toEqual([]);
  expect(v({}, "$['constructor']")).toEqual([]);
});

it('refuses invalid and foreign syntax', () => {
  for (const bad of [
    '$.',
    '$[01]',
    '$[-0]',
    '$[9007199254740992]',
    '$[?(@.a > 1]',
    '$[?@.a =~ /x/]',
    '$[?@.a + 1 > 2]',
    '$[?foo(@)]',
    '$[?length(@)]',
    '$[?match(@, "a") == true]',
    '$[?count(1) > 0]',
    '$[?@ == True]',
    'store.book',
    '',
  ])
    expect(refusal(formula, { data: store, query: bad })).toBeTruthy();
});

it('resolves the RFC 6901 examples', () => {
  const d: Json = {
    foo: ['bar', 'baz'],
    '': 0,
    'a/b': 1,
    'c%d': 2,
    'e^f': 3,
    'g|h': 4,
    'i\\j': 5,
    'k"l': 6,
    ' ': 7,
    'm~n': 8,
  };
  const cases: [string, Json][] = [
    ['#', d],
    ['/foo', ['bar', 'baz']],
    ['/foo/0', 'bar'],
    ['/', 0],
    ['/a~1b', 1],
    ['/c%d', 2],
    ['#/c%25d', 2],
    ['#/e%5Ef', 3],
    ['#/g%7Ch', 4],
    ['#/i%5Cj', 5],
    ['#/k%22l', 6],
    ['#/%20', 7],
    ['/m~0n', 8],
  ];
  for (const [p, want] of cases) expect(v(d, p)).toEqual([want]);
  for (const p of ['/foo/01', '/foo/-', '/foo/2', '/toString']) {
    const o = q(d, p);
    expect(o.count).toBe(0);
    expect(o.note).toContain('does not resolve');
  }
  expect(refusal(formula, { data: d, query: '/a~2' })).toContain('~');
  expect(refusal(formula, { data: d, query: '#/%zz' })).toContain('percent');
});

it('bounds the result and the work', () => {
  const a = Array.from({ length: 1200 }, (_, i) => i);
  expect(refusal(formula, { data: a, query: '$[*]' })).toContain('limit');
  expect(refusal(formula, { data: a, query: '$[?count($[*]) > 0]' })).toBeTruthy();
});

it('runs pattern filters over documents near the size limit', () => {
  const query = "$[?match(@.name, '[a-z]+-[0-9]+@example\\\\.com')]";
  const same = Array.from({ length: 450 }, () => ({ name: 'customer-123@example.com' }));
  expect(q(same, query).count).toBe(450);
  const distinct = Array.from({ length: 800 }, (_, i) => ({ name: `customer-${i}@example.com` }));
  expect(q(distinct, query).count).toBe(800);
  expect(q(distinct, "$[?search(@.name, '-79[0-9]@')]").count).toBe(10);
  expect(q(['abc', 'abcd'], "$[?match(@, '.{0,3}')]").count).toBe(1);
  expect(q(['abc'], "$[?match(@, '[a-z]{1,5000}c')]").count).toBe(1);
});
