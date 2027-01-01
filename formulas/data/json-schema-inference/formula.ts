import { defineFormula, f, type Json, type JsonObject, refuse } from 'formulast';
import { clip, Dict, isObj } from '../_shared/w1-json-core';

type Shape = {
  seen: number;
  nul: boolean;
  bool: boolean;
  int: boolean;
  num: boolean;
  str: boolean;
  arr: Shape | null;
  obj: { count: number; keys: string[]; props: Dict<Shape> } | null;
};

const MAX_FIELDS = 1000;
const MAX_ROWS = 300;
const MAX_OUT = 60000;
const RESERVED = new Set(
  (
    'any unknown never number string boolean object symbol bigint undefined null void true false this Record Array ' +
    'break case catch class const continue debugger default delete do else enum export extends finally for function if import in instanceof new return super switch throw try typeof var while with implements interface let package private protected public static yield await arguments eval'
  ).split(' '),
);

const blank = (): Shape => ({
  seen: 0,
  nul: false,
  bool: false,
  int: false,
  num: false,
  str: false,
  arr: null,
  obj: null,
});

function types(s: Shape, ints: boolean): string[] {
  const t: string[] = [];
  if (s.obj) t.push('object');
  if (s.arr) t.push('array');
  if (s.str) t.push('string');
  if (s.num || (s.int && !ints)) t.push('number');
  else if (s.int) t.push('integer');
  if (s.bool) t.push('boolean');
  if (s.nul) t.push('null');
  return t;
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const prop = (k: string) => (IDENT.test(k) ? k : JSON.stringify(k));
const seg = (k: string) => (IDENT.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`);

export default defineFormula({
  title: 'JSON Schema inference',
  summary: 'Derives a JSON Schema and matching TypeScript types from one or more JSON samples.',
  about:
    'Merges every value seen at the same place into one type. Array items are merged into a single item type, and objects at the same place into a single object type. A property missing from some of those objects is optional. Mixed types become a union (anyOf in the schema), and null makes a type nullable. Whole numbers give integer unless you turn that off. An array that was always empty accepts any items, and an object that was always empty accepts any properties. The result describes only the samples given, so check it before relying on it: enums, formats, tuples, and discriminated unions are not inferred. The schema follows draft 2020-12. Limits: 30,000 characters of samples and 1,000 distinct fields; the table lists the first 300.',
  tags: [
    'json',
    'json schema',
    'json to typescript',
    'generate json schema',
    'typescript types',
    'infer schema',
    'json to type',
    'type inference',
  ],
  sources: [
    {
      title: 'JSON Schema Core, draft 2020-12',
      url: 'https://json-schema.org/draft/2020-12/json-schema-core',
    },
    {
      title: 'TypeScript handbook: Everyday types',
      url: 'https://www.typescriptlang.org/docs/handbook/2/everyday-types.html',
    },
  ],
  inputs: {
    samples: f.json({ label: 'Sample JSON', maxLength: 30000 }),
    mode: f.choice({
      label: 'The input is',
      default: 'single',
      options: { single: 'One sample', many: 'A list of separate samples' },
      help: 'Choose a list to merge the items of a top-level array into one type.',
    }),
    typeName: f.text({ label: 'Root type name', default: 'Root', maxLength: 60, advanced: true }),
    style: f.choice({
      label: 'TypeScript style',
      default: 'named',
      advanced: true,
      options: { named: 'Named interfaces', inline: 'One inline type' },
    }),
    integers: f.boolean({ label: 'Use integer for whole numbers', default: true, advanced: true }),
    allRequired: f.boolean({
      label: 'Make every property required',
      default: false,
      advanced: true,
    }),
    closed: f.boolean({
      label: 'Forbid unlisted properties',
      help: 'Adds additionalProperties: false to objects that have properties.',
      default: false,
      advanced: true,
    }),
  },
  outputs: {
    fieldCount: f.integer({ label: 'Properties found' }),
    optionalCount: f.integer({ label: 'Optional properties' }),
    sampleCount: f.integer({ label: 'Samples' }),
    typescript: f.code({ label: 'TypeScript', syntax: 'text', maxLength: 50000 }),
    schemaText: f.code({ label: 'JSON Schema', syntax: 'json', maxLength: 50000 }),
    note: f.optional(f.text({ label: 'Note' })),
    fields: f.table({
      label: 'Fields',
      max: MAX_ROWS,
      columns: {
        path: f.text({ label: 'Path' }),
        type: f.text({ label: 'Type' }),
        required: f.boolean({ label: 'Required' }),
        seen: f.integer({ label: 'Times seen' }),
      },
    }),
  },
  compute: ({ samples, mode, typeName, style, integers, allRequired, closed }) => {
    const name = typeName.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || RESERVED.has(name))
      refuse(
        'Use a type name made of letters, digits, and underscores that starts with a letter, such as Order.',
        'typeName',
      );
    let list: Json[] = [samples];
    if (mode === 'many') {
      if (!Array.isArray(samples))
        refuse('To merge separate samples, give them as a JSON array.', 'samples');
      if (!samples.length) refuse('Give at least one sample.', 'samples');
      list = samples;
    }
    let count = 0;
    const observe = (s: Shape, v: Json) => {
      s.seen++;
      if (v === null) s.nul = true;
      else if (typeof v === 'boolean') s.bool = true;
      else if (typeof v === 'string') s.str = true;
      else if (typeof v === 'number') {
        if (Number.isInteger(v)) s.int = true;
        else s.num = true;
      } else if (Array.isArray(v)) {
        s.arr ??= blank();
        for (const x of v) observe(s.arr, x);
      } else if (isObj(v)) {
        s.obj ??= { count: 0, keys: [], props: new Dict<Shape>() };
        const o = s.obj;
        o.count++;
        for (const k of Object.keys(v)) {
          let p = o.props.get(k);
          if (!p) {
            if (++count > MAX_FIELDS)
              refuse(`The samples have more than ${MAX_FIELDS} distinct properties.`, 'samples');
            p = blank();
            o.props.set(k, p);
            o.keys.push(k);
          }
          observe(p, v[k]);
        }
      }
    };
    const root = blank();
    for (const v of list) observe(root, v);

    const req = (s: Shape, o: { count: number }) => allRequired || s.seen === o.count;

    const schema = (s: Shape): JsonObject => {
      const t = types(s, integers);
      if (!t.length) return {};
      const one = (k: string): JsonObject => {
        const out: JsonObject = { type: k };
        if (k === 'object' && s.obj?.keys.length) {
          const o = s.obj;
          const props: JsonObject = {};
          const r: string[] = [];
          for (const n of o.keys) {
            const p = o.props.get(n)!;
            props[n] = schema(p);
            if (req(p, o)) r.push(n);
          }
          out.properties = props;
          if (r.length) out.required = r;
          if (closed) out.additionalProperties = false;
        }
        if (k === 'array' && s.arr) out.items = schema(s.arr);
        return out;
      };
      if (t.length === 1) return one(t[0]);
      if (t.length === 2 && s.nul) return { ...one(t[0]), type: t };
      return { anyOf: t.map(one) };
    };
    const doc: JsonObject = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      ...schema(root),
    };
    let schemaText = JSON.stringify(doc, null, 2);
    if (schemaText.length > 50000) schemaText = JSON.stringify(doc);

    // TypeScript
    const decls: string[] = [];
    const used = new Dict<true>();
    used.set(name, true);
    let size = 0;
    const fresh = (hint: string) => {
      let base = hint
        .slice(0, 60)
        .split(/[^A-Za-z0-9]+/)
        .filter(Boolean)
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join('');
      if (!base) base = 'Item';
      if (/^[0-9]/.test(base)) base = `T${base}`;
      let n = base;
      for (let i = 2; used.has(n) || RESERVED.has(n); i++) n = `${base}${i}`;
      used.set(n, true);
      return n;
    };
    const body = (o: NonNullable<Shape['obj']>, ind: string): string => {
      const inner = `${ind}  `;
      const lines = o.keys.map((k) => {
        const p = o.props.get(k)!;
        const line = `${inner}${prop(k)}${req(p, o) ? '' : '?'}: ${ts(p, k, inner)};`;
        size += inner.length + k.length + 20;
        if (size > MAX_OUT)
          refuse(
            'The inferred types are too large to show. Use fewer or smaller samples.',
            'samples',
          );
        return line;
      });
      return `{\n${lines.join('\n')}\n${ind}}`;
    };
    const declare = (n: string, o: NonNullable<Shape['obj']>) => {
      const at = decls.length;
      decls.push('');
      decls[at] = `export interface ${n} ${body(o, '')}`;
    };
    const ts = (s: Shape, hint: string, ind: string, own?: string): string => {
      const parts: string[] = [];
      if (s.obj) {
        if (!s.obj.keys.length) parts.push('Record<string, unknown>');
        else if (style === 'inline') parts.push(body(s.obj, ind));
        else {
          const n = own ?? fresh(hint);
          declare(n, s.obj);
          parts.push(n);
        }
      }
      if (s.arr) {
        const item = ts(
          s.arr,
          hint.length > 1 && /[^s]s$/.test(hint) ? hint.slice(0, -1) : `${hint}Item`,
          ind,
        );
        parts.push(types(s.arr, false).length > 1 ? `(${item})[]` : `${item}[]`);
      }
      if (s.str) parts.push('string');
      if (s.num || s.int) parts.push('number');
      if (s.bool) parts.push('boolean');
      if (s.nul) parts.push('null');
      return parts.length ? parts.join(' | ') : 'unknown';
    };
    let typescript: string;
    if (style === 'named') {
      const only = root.obj?.keys.length && types(root, false).length === 1;
      if (only) declare(name, root.obj!);
      else {
        decls.push('');
        const own = root.obj?.keys.length ? fresh(`${name}Data`) : undefined;
        decls[0] = `export type ${name} = ${ts(root, name, '', own)};`;
      }
      typescript = decls.join('\n\n');
    } else typescript = `export type ${name} = ${ts(root, name, '')};`;
    if (typescript.length > MAX_OUT || schemaText.length > MAX_OUT)
      refuse('The inferred types are too large to show. Use fewer or smaller samples.', 'samples');

    const fields: { path: string; type: string; required: boolean; seen: number }[] = [];
    let optional = 0;
    let rows = 0;
    const walk = (s: Shape, path: string, required: boolean) => {
      rows++;
      if (!required) optional++;
      if (fields.length < MAX_ROWS)
        fields.push({
          path: clip(path, 200),
          type: types(s, integers).join(' | ') || 'any',
          required,
          seen: s.seen,
        });
      if (s.obj)
        for (const k of s.obj.keys) {
          const p = s.obj.props.get(k)!;
          walk(p, path.length > 200 ? path : path + seg(clip(k, 200)), req(p, s.obj));
        }
      if (s.arr) walk(s.arr, path.length > 200 ? path : `${path}[]`, true);
    };
    walk(root, '$', true);

    return {
      fieldCount: count,
      optionalCount: optional,
      sampleCount: list.length,
      typescript,
      schemaText,
      note: rows > MAX_ROWS ? `The table lists the first ${MAX_ROWS} of ${rows} rows.` : null,
      fields,
    };
  },
  checks: {
    'The schema is JSON': (o) => typeof JSON.parse(o.schemaText) === 'object',
    'Optional properties are a subset': (o) => o.optionalCount <= o.fieldCount,
  },
  probes: [
    {
      samples: Array.from({ length: 400 }, (_, i) => ({
        id: i,
        [`k${i % 50}`]: i % 2 ? 'x' : null,
        tags: [i, 'a'],
      })),
      mode: 'many',
    },
    {
      samples: Object.fromEntries(Array.from({ length: 900 }, (_, i) => [`key${i}`, { a: i }])),
      mode: 'single',
    },
    {
      samples: Object.fromEntries(Array.from({ length: 450 }, (_, i) => [`key${i}`, { a: [i] }])),
      mode: 'single',
      style: 'inline',
    },
  ],
  examples: [
    {
      title: 'Merged user records',
      inputs: {
        mode: 'many',
        typeName: 'User',
        samples: [
          {
            id: 1,
            name: 'Ada',
            email: 'ada@example.com',
            score: 9.5,
            tags: ['admin'],
            address: { city: 'London' },
          },
          {
            id: 2,
            name: 'Lin',
            email: null,
            score: 7,
            tags: [],
            address: { city: 'Oslo', zip: '0150' },
            nickname: 'L',
          },
        ],
      },
      outputs: {
        fieldCount: 9,
        optionalCount: 2,
        sampleCount: 2,
        typescript:
          'export interface User {\n  id: number;\n  name: string;\n  email: string | null;\n  score: number;\n  tags: string[];\n  address: Address;\n  nickname?: string;\n}\n\nexport interface Address {\n  city: string;\n  zip?: string;\n}',
      },
    },
    {
      title: 'Single API response',
      inputs: {
        typeName: 'Page',
        samples: {
          total: 2,
          items: [
            { sku: 'A-1', qty: 3 },
            { sku: 'B-7', qty: 'n/a', gift: true },
          ],
        },
      },
      outputs: {
        fieldCount: 5,
        optionalCount: 1,
        typescript:
          'export interface Page {\n  total: number;\n  items: Item[];\n}\n\nexport interface Item {\n  sku: string;\n  qty: string | number;\n  gift?: boolean;\n}',
      },
    },
    {
      title: 'Inline type with quoted keys',
      inputs: {
        style: 'inline',
        closed: true,
        samples: {
          'content-type': 'text/plain',
          matrix: [
            [1, 2],
            [3, null],
          ],
          meta: {},
        },
      },
      outputs: {
        fieldCount: 3,
        typescript:
          'export type Root = {\n  "content-type": string;\n  matrix: (number | null)[][];\n  meta: Record<string, unknown>;\n};',
      },
    },
    {
      title: 'Mixed top-level samples',
      inputs: { mode: 'many', samples: [1, 'two', null, [true]], integers: false },
      outputs: {
        fieldCount: 0,
        typescript: 'export type Root = boolean[] | string | number | null;',
        schemaText:
          '{\n  "$schema": "https://json-schema.org/draft/2020-12/schema",\n  "anyOf": [\n    {\n      "type": "array",\n      "items": {\n        "type": "boolean"\n      }\n    },\n    {\n      "type": "string"\n    },\n    {\n      "type": "number"\n    },\n    {\n      "type": "null"\n    }\n  ]\n}',
      },
    },
  ],
  refusals: [
    { inputs: { samples: { a: 1 }, mode: 'many' }, message: 'JSON array' },
    { inputs: { samples: { a: 1 }, typeName: 'my type' }, message: 'type name' },
  ],
});
