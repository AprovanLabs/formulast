import type { Json } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const go = (samples: Json, o: object = {}) => run(formula, { samples, ...o });
const schema = (samples: Json, o: object = {}) => {
  const { $schema, ...rest } = JSON.parse(go(samples, o).schemaText);
  expect($schema).toBe('https://json-schema.org/draft/2020-12/schema');
  return rest;
};
const many = { mode: 'many' };

it('merges samples and marks optional properties', () => {
  const s: Json = [
    { id: 1, tag: 'a', price: 2 },
    { id: 2, price: 2.5 },
  ];
  expect(schema(s, many)).toEqual({
    type: 'object',
    properties: { id: { type: 'integer' }, tag: { type: 'string' }, price: { type: 'number' } },
    required: ['id', 'price'],
  });
  const o = go(s, many);
  expect([o.fieldCount, o.optionalCount, o.sampleCount]).toEqual([3, 1, 2]);
  expect(o.fields).toContainEqual({ path: '$.tag', type: 'string', required: false, seen: 1 });
  expect(schema(s, { ...many, allRequired: true }).required).toEqual(['id', 'tag', 'price']);
});

it('treats a single array as one sample', () => {
  expect(schema([{ a: 1 }, { b: true }])).toEqual({
    type: 'array',
    items: { type: 'object', properties: { a: { type: 'integer' }, b: { type: 'boolean' } } },
  });
});

it('builds nullable types and unions', () => {
  expect(schema(['a', null], many)).toEqual({ type: ['string', 'null'] });
  expect(schema([null], many)).toEqual({ type: 'null' });
  expect(schema([1, 'a', null], many)).toEqual({
    anyOf: [{ type: 'string' }, { type: 'integer' }, { type: 'null' }],
  });
  expect(go([{ a: 1 }, null], many).typescript).toBe(
    'export type Root = RootData | null;\n\nexport interface RootData {\n  a: number;\n}',
  );
});

it('leaves empty containers open', () => {
  expect(schema({ a: [], o: {} }, { closed: true })).toEqual({
    type: 'object',
    properties: { a: { type: 'array', items: {} }, o: { type: 'object' } },
    required: ['a', 'o'],
    additionalProperties: false,
  });
  expect(go({ a: [] }, { style: 'inline' }).typescript).toContain('a: unknown[];');
  expect(schema(4, { integers: false })).toEqual({ type: 'number' });
});

it('writes safe TypeScript names', () => {
  const ts = go({
    'a-b': { x: 1 },
    a_b: { x: 1 },
    '9': { x: 1 },
    '': { x: 1 },
    'q"\\': 1,
    record: { x: 1 },
    constructor: 1,
    toString: { x: 1 },
  }).typescript;
  for (const n of ['AB', 'AB2', 'T9', 'Item', 'Record2', 'ToString'])
    expect(ts).toContain(`export interface ${n} {`);
  expect(ts).toContain('"q\\"\\\\": number;');
  expect(ts).toContain('constructor: number;');
});

it('refuses bad input and oversized results', () => {
  expect(refusal(formula, { samples: [], mode: 'many' })).toContain('at least one');
  expect(refusal(formula, { samples: 1, typeName: 'string' })).toContain('type name');
  const wide = Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [`k${i}`, 1]));
  expect(refusal(formula, { samples: wide })).toContain('1000');
  const some = go(Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`k${i}`, 1])));
  expect(some.fields).toHaveLength(300);
  expect(some.note).toContain('300');
});
