import type { Json } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const go = (schema: Json, data: Json) => run(formula, { schema, data });
const ok = (schema: Json, data: Json) => go(schema, data).valid;

it('applies each assertion', () => {
  const cases: [Json, Json[], Json[]][] = [
    [true, [1, {}], []],
    [false, [], [1]],
    [{ type: 'integer' }, [3], [3.5, '3']],
    [{ type: ['string', 'null'] }, ['a'], [1]],
    [{ enum: [1, { a: 1, b: 2 }] }, [1, { b: 2, a: 1 }], ['1', { a: 1 }]],
    [{ const: [1, 2] }, [[1, 2]], [[2, 1]]],
    [{ minimum: 1, maximum: 3 }, [1, 3, 'x'], [0.9, 3.1]],
    [{ exclusiveMinimum: 1, exclusiveMaximum: 3 }, [2], [1, 3]],
    [{ multipleOf: 0.01 }, [0.07, 19.99, -0.3, 0], [0.075]],
    [{ multipleOf: 1e-8 }, [1.23e-6], [1.234e-6]],
    [{ minLength: 2, maxLength: 2 }, ['😀😀'], ['😀', 'abc']],
    [{ pattern: 'b+c' }, ['abbc', 5], ['ac']],
    [{ pattern: '^[a-z]{2,3}(?:-\\d+)?$' }, ['ab', 'abc-12'], ['a', 'abcd', 'ab-']],
    [{ minItems: 1, maxItems: 2 }, [[1]], [[], [1, 2, 3]]],
    [
      { uniqueItems: true },
      [[1, '1', true]],
      [
        [
          { a: 1, b: 2 },
          { b: 2, a: 1 },
        ],
      ],
    ],
    [{ minProperties: 1, maxProperties: 1 }, [{ a: 1 }], [{}, { a: 1, b: 2 }]],
    [{ required: ['toString'] }, [{ toString: 1 }], [{}]],
    [{ properties: { constructor: false } }, [{}], [{ constructor: 1 }]],
    [
      { patternProperties: { '^x': { type: 'number' } }, additionalProperties: false },
      [{ x1: 1 }],
      [{ x1: 'a' }, { y: 1 }],
    ],
    [{ propertyNames: { maxLength: 2 } }, [{ ab: 1 }], [{ abc: 1 }]],
    [{ dependentRequired: { a: ['b'] } }, [{ a: 1, b: 2 }, { b: 1 }], [{ a: 1 }]],
    [{ dependentSchemas: { a: { required: ['b'] } } }, [{}], [{ a: 1 }]],
    [
      { prefixItems: [{ type: 'string' }], items: { type: 'number' } },
      [[], ['a', 1]],
      [[1], ['a', 'b']],
    ],
    [{ contains: { const: 1 } }, [[0, 1]], [[0]]],
    [{ contains: { const: 1 }, minContains: 0, maxContains: 1 }, [[], [1]], [[1, 1]]],
    [{ allOf: [{ minimum: 1 }, { maximum: 2 }] }, [1], [3]],
    [{ anyOf: [{ type: 'string' }, { type: 'number' }] }, [1, 'a'], [true]],
    [{ oneOf: [{ type: 'integer' }, { minimum: 2 }] }, [1, 2.5], [3, 1.5]],
    [{ not: { type: 'string' } }, [1], ['a']],
    [
      JSON.parse('{"if":{"minimum":0},"then":{"multipleOf":2},"else":{"multipleOf":3}}'),
      [4, -3],
      [3, -4],
    ],
  ];
  for (const [s, good, bad] of cases) {
    for (const d of good) expect([s, d, ok(s, d)]).toEqual([s, d, true]);
    for (const d of bad) expect([s, d, ok(s, d)]).toEqual([s, d, false]);
  }
});

it('lists every error with its path', () => {
  const o = go(
    {
      required: ['id', 'name'],
      properties: { 'a/b': { items: { type: 'number' } } },
    },
    { 'a/b': [1, 'x', null] },
  );
  expect(o.verdict).toBe('Invalid: 4 errors');
  expect(o.errors.map((e: any) => [e.path, e.keyword, e.schemaPath])).toEqual([
    ['', 'required', '/required'],
    ['', 'required', '/required'],
    ['/a~1b/1', 'type', '/properties/a~1b/items/type'],
    ['/a~1b/2', 'type', '/properties/a~1b/items/type'],
  ]);
});

it('resolves local references', () => {
  const s = {
    $defs: { 'a/b%': { type: 'number' } },
    $ref: '#/$defs/a~1b%25',
    maximum: 5,
  };
  expect(ok(s, 3)).toBe(true);
  expect(ok(s, 6)).toBe(false);
  expect(ok(s, 'x')).toBe(false);
  const tree = { type: 'object', properties: { next: { $ref: '#' } } };
  expect(go(tree, { next: { next: 1 } }).errors[0].path).toBe('/next/next');
});

it('ignores annotations and names unknown keywords', () => {
  expect(go({ title: 't', description: 'd', default: 1, $comment: 'c' }, 2).note).toBe(null);
  expect(go({ format: 'email' }, 'nope')).toMatchObject({ valid: true });
  expect(go({ format: 'email' }, 'nope').note).toContain('format');
  expect(go({ 'x-owner': 1 }, 1).note).toContain('x-owner');
});

it('refuses unsupported and malformed schemas', () => {
  const bad: Json[] = [
    { unevaluatedItems: false },
    { properties: { a: { $dynamicRef: '#x' } } },
    { $ref: '#anchor' },
    { $ref: '#/$defs/missing' },
    { $ref: 'other.json' },
    { items: { $id: 'urn:x' } },
    { $schema: 'http://json-schema.org/draft-07/schema#' },
    { dependencies: {} },
    { items: [{}] },
    { exclusiveMinimum: true },
    { pattern: '(?=a)' },
    { pattern: '(a)\\1' },
    { type: 'float' },
    { minLength: -1 },
    { multipleOf: 0 },
    { allOf: [] },
    'string',
  ];
  for (const s of bad)
    expect([s, refusal(formula, { schema: s, data: 1 })]).toEqual([
      s,
      expect.stringContaining('Schema'),
    ]);
});

it('guards recursion and work', () => {
  expect(refusal(formula, { schema: { $ref: '#' }, data: 1 })).toContain('recurses');
  const defs: Record<string, Json> = { d0: { type: 'number' } };
  for (let i = 1; i < 25; i++) {
    const r = { $ref: `#/$defs/d${i - 1}` };
    defs[`d${i}`] = { allOf: [r, r] };
  }
  expect(refusal(formula, { schema: { $defs: defs, $ref: '#/$defs/d24' }, data: 1 })).toContain(
    'work steps',
  );
  expect(ok({ pattern: '^(a+)+$' }, `${'a'.repeat(200)}!`)).toBe(false);
  const o = go({ items: false, prefixItems: [true] }, [1, 2]);
  expect(o.errorCount).toBe(1);
  const many = go(
    { items: { type: 'string' } },
    Array.from({ length: 250 }, () => 0),
  );
  expect([many.errorCount, many.errors.length]).toEqual([250, 200]);
});

it('checks patterns across documents near the size limit', () => {
  const schema = {
    type: 'array',
    items: {
      type: 'object',
      properties: { email: { type: 'string', pattern: '^[^@\\s]+@[^@\\s]+\\.[a-z]{2,}$' } },
    },
  };
  const same = Array.from({ length: 145 }, () => ({ email: 'ada.lovelace@example.com' }));
  expect(ok(schema, same)).toBe(true);
  const distinct = Array.from({ length: 500 }, (_, i) => ({
    email: `ada${i.toString(36)}.lovelace@example.com`,
  }));
  expect(ok(schema, distinct)).toBe(true);
  distinct[499].email = 'broken@example';
  expect(go(schema, distinct).errors[0].path).toBe('/499/email');
  const words = Array.from({ length: 1500 }, (_, i) => `w${i.toString(36)}x`);
  expect(ok({ items: { pattern: '^w[a-z0-9]+x$' } }, words)).toBe(true);
  expect(ok({ items: { pattern: 'w.*x' } }, words)).toBe(true);
});

it('supports long repetitions, long patterns, and Unicode properties', () => {
  const m = (pattern: string, s: string) => ok({ pattern }, s);
  expect(m('^.{0,1000}$', 'hello')).toBe(true);
  expect(m('^.{0,1000}$', 'a'.repeat(1001))).toBe(false);
  expect(m('^.{0,1000}$', '😀'.repeat(1000))).toBe(true);
  expect(m('^[a-z]{2,5000}@[a-z.]{1,5000}$', 'ab@c.d')).toBe(true);
  expect(m('^[a-z]{2,5000}@[a-z.]{1,5000}$', 'a@c.d')).toBe(false);
  expect(m('^(?:ab|cd){1,3000}$', 'abcdab')).toBe(true);
  expect(m('^(?:ab|cd){1,3000}$', 'abc')).toBe(false);
  expect(m('^a{1500,1600}b?$', `${'a'.repeat(1550)}b`)).toBe(true);
  expect(m('^a{1500,1600}b?$', 'a'.repeat(1601))).toBe(false);
  expect(m('^(?:ab){700,800}$', 'ab'.repeat(750))).toBe(true);
  expect(m('^(?:ab){700,800}$', 'ab'.repeat(801))).toBe(false);
  expect(m('^(?:ab){700,800}$', 'ab')).toBe(false);
  expect(m(`^(?:${Array.from({ length: 150 }, (_, i) => `w${i}`).join('|')})$`, 'w149')).toBe(true);
  expect(m('^\\p{Script=Latin}+$', 'abc')).toBe(true);
  expect(m('^\\p{Script=Latin}+$', 'αβγ')).toBe(false);
  expect(m('\\p{Emoji_Presentation}', 'hi 😀')).toBe(true);
  expect(m('^\\cJ$', '\n')).toBe(true);
  expect(refusal(formula, { schema: { pattern: '\\p{Nope}' }, data: 'a' })).toContain('Unknown');
  expect(refusal(formula, { schema: { pattern: 'a'.repeat(2001) }, data: 'a' })).toContain('2000');
});

it('refuses Unicode properties named like object keys', () => {
  for (const name of ['constructor', '__proto__', 'toString'])
    expect(refusal(formula, { schema: { pattern: `\\p{${name}}` }, data: 'a' })).toContain(
      'Unknown',
    );
});
