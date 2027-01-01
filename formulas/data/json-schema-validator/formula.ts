import { defineFormula, f, type Json, plural } from 'formulast';
import { clip } from '../_shared/w1-json-core';
import { validate } from './schema';

const user: Json = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  required: ['name', 'email', 'roles'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    email: { type: 'string', pattern: '^[^@\\s]+@[^@\\s]+\\.[a-z]{2,}$' },
    age: { type: 'integer', minimum: 0 },
    roles: {
      type: 'array',
      items: { enum: ['admin', 'editor', 'viewer'] },
      minItems: 1,
      uniqueItems: true,
    },
  },
};

const tree: Json = {
  $defs: {
    node: {
      type: 'object',
      required: ['value'],
      properties: {
        value: { type: 'number' },
        children: { type: 'array', items: { $ref: '#/$defs/node' } },
      },
    },
  },
  $ref: '#/$defs/node',
};

const bomb = (): Json => {
  const defs: Record<string, Json> = { d0: { type: 'number' } };
  for (let i = 1; i < 30; i++)
    defs[`d${i}`] = { allOf: [{ $ref: `#/$defs/d${i - 1}` }, { $ref: `#/$defs/d${i - 1}` }] };
  return { $defs: defs, $ref: '#/$defs/d29' };
};

export default defineFormula({
  title: 'JSON Schema validator',
  summary: 'Validates a JSON document against a JSON Schema and lists every error with its path.',
  about:
    'Checks draft 2020-12 with local $ref pointers. unevaluated*, $anchor, $dynamicRef, $vocabulary, remote refs, nested $id, other drafts, and legacy keywords are refused. Annotations, including format, are ignored; unknown keywords are ignored and listed. Patterns are ECMAScript with Unicode properties and any repeat count, minus lookaround, backreferences, inline flags, patterns over 2,000 characters, and groups nested over 50 deep. Lengths count code points, numbers are 64-bit floats, and multipleOf is exact. anyOf, oneOf, and not report one error each. Limits: 200 listed errors, 120 nested schema levels, and 30,000 work steps. A typical pattern costs about one step per character checked, so a full 20,000-character document fits; many patterns on the same text, thousands of distinct characters, or intricate repetitions can exceed it.',
  tags: [
    'json',
    'json schema',
    'validate json',
    'schema validation',
    'draft 2020-12',
    'does this json match the schema',
    'ajv',
  ],
  sources: [
    {
      title: 'JSON Schema Core, draft 2020-12',
      url: 'https://json-schema.org/draft/2020-12/json-schema-core',
    },
    {
      title: 'JSON Schema Validation, draft 2020-12',
      url: 'https://json-schema.org/draft/2020-12/json-schema-validation',
    },
  ],
  inputs: {
    schema: f.json({
      label: 'JSON Schema',
      maxLength: 20000,
      help: 'A draft 2020-12 schema object, or true or false.',
    }),
    data: f.json({ label: 'JSON document', maxLength: 20000 }),
  },
  outputs: {
    verdict: f.text({ label: 'Verdict' }),
    valid: f.hidden(f.boolean({ label: 'Valid' })),
    errorCount: f.integer({ label: 'Errors' }),
    errors: f.table({
      label: 'Validation errors',
      columns: {
        path: f.text({ label: 'Path' }),
        keyword: f.text({ label: 'Keyword' }),
        message: f.text({ label: 'Message' }),
        schemaPath: f.text({ label: 'Schema path' }),
      },
      help: 'Paths are JSON Pointers; an empty path is the root.',
    }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ schema, data }) => {
    const r = validate(schema, data);
    const notes: string[] = [];
    if (r.total > r.errors.length)
      notes.push(`Listing the first ${r.errors.length} of ${r.total} errors.`);
    if (r.formats) notes.push('format is an annotation in draft 2020-12 and was not checked.');
    if (r.ignored.length) notes.push(`Ignored unknown keywords: ${r.ignored.join(', ')}.`);
    return {
      verdict: r.total ? `Invalid: ${plural(r.total, 'error')}` : 'Valid',
      valid: r.total === 0,
      errorCount: r.total,
      errors: r.errors.map((e) => ({
        ...e,
        path: clip(e.path, 200),
        schemaPath: clip(e.schemaPath, 200),
      })),
      note: notes.length ? notes.join(' ') : null,
    };
  },
  checks: { 'Verdict matches the error count': (o) => o.valid === (o.errorCount === 0) },
  probes: [
    { schema: bomb(), data: 1 },
    { schema: { $ref: '#' }, data: 1 },
    {
      schema: { items: user },
      data: Array.from({ length: 200 }, (_, i) => ({
        name: 'n',
        email: `a${i}@b.co`,
        roles: ['admin'],
      })),
    },
    { schema: { items: { type: 'string' } }, data: Array.from({ length: 2000 }, (_, i) => i) },
    {
      schema: { uniqueItems: true, items: { multipleOf: 0.01 } },
      data: Array.from({ length: 800 }, (_, i) => i / 100),
    },
    { schema: { pattern: '^(a+)+$' }, data: `${'a'.repeat(3000)}!` },
    {
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            email: { type: 'string', pattern: '^[^@\\s]+@[^@\\s]+\\.[a-z]{2,}$' },
          },
        },
      },
      data: Array.from({ length: 500 }, (_, i) => ({
        email: `user${i.toString(36)}.name@example.com`,
      })),
    },
    {
      schema: {
        items: { allOf: [{ pattern: '^.{0,1000}$' }, { pattern: '^[a-z]{1,5000}\\d?$' }] },
      },
      data: Array.from({ length: 800 }, (_, i) => `value${'x'.repeat(i % 20)}${i % 10}`),
    },
    {
      schema: { pattern: '[ab]*a[ab]{12}c|d' },
      data: Array.from({ length: 15000 }, (_, i) => 'ab'[((i * i + (i >> 3)) % 7) & 1]).join(''),
    },
  ],
  examples: [
    {
      title: 'User record with mistakes',
      inputs: {
        schema: user,
        data: {
          name: '',
          email: 'ada@example',
          age: 36.5,
          roles: ['admin', 'admin'],
          team: 'core',
        },
      },
      outputs: {
        verdict: 'Invalid: 5 errors',
        errorCount: 5,
        errors: [
          { path: '/name', keyword: 'minLength' },
          { path: '/email', keyword: 'pattern' },
          { path: '/age', keyword: 'type' },
          { path: '/roles', keyword: 'uniqueItems' },
          { path: '/team', keyword: 'additionalProperties' },
        ],
      },
    },
    {
      title: 'Valid user record',
      inputs: {
        schema: user,
        data: { name: 'Ada', email: 'ada@example.com', age: 36, roles: ['admin'] },
      },
      outputs: { verdict: 'Valid', valid: true, errorCount: 0 },
    },
    {
      title: 'Recursive tree with $ref',
      inputs: {
        schema: tree,
        data: { value: 1, children: [{ value: 2, children: [{ value: 'x' }] }, {}] },
      },
      outputs: {
        errors: [
          {
            path: '/children/0/children/0/value',
            keyword: 'type',
            schemaPath: '/$defs/node/properties/value/type',
          },
          { path: '/children/1', keyword: 'required' },
        ],
      },
    },
    {
      title: 'Tuple and exclusive choice',
      inputs: {
        schema: {
          type: 'array',
          prefixItems: [
            { const: 'point' },
            { oneOf: [{ type: 'number', multipleOf: 0.5 }, { type: 'integer' }] },
          ],
          items: false,
        },
        data: ['point', 4, 9],
      },
      outputs: {
        errors: [
          { path: '/1', keyword: 'oneOf' },
          { path: '', keyword: 'items' },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { schema: { unevaluatedProperties: false }, data: {} }, message: 'not supported' },
    {
      inputs: { schema: { $ref: 'https://example.com/user.json' }, data: {} },
      message: 'local references',
    },
  ],
});
