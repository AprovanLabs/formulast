import { defineFormula, f, plural, refuse } from 'formulast';
import { child, clip, Dict } from '../_shared/w1-json-core';
import { JsonError, locator, type Node, numberIssue, parseJson } from '../_shared/w1-json-parse';

const MAX_DEPTH = 64;
const MAX_ISSUES = 200;
const MAX_OUT = 50000;

type Issue = { kind: string; at: number; path: string | null; detail: string };

const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function write(root: Node, unit: string, sort: boolean): string | null {
  const out: string[] = [];
  let size = 0;
  const put = (t: string) => {
    out.push(t);
    size += t.length;
  };
  const line = (d: number) => (unit ? `\n${unit.repeat(d)}` : '');
  const colon = unit ? ': ' : ':';
  const go = (n: Node, d: number) => {
    if (size > MAX_OUT) return;
    if (n.t === 'a') {
      if (!n.items.length) return put('[]');
      const inner = line(d + 1);
      put('[');
      for (let i = 0; i < n.items.length; i++) {
        put(i ? `,${inner}` : inner);
        go(n.items[i], d + 1);
      }
      put(`${line(d)}]`);
    } else if (n.t === 'o') {
      const len = n.keys.length;
      if (!len) return put('{}');
      let order: number[] | null = null;
      if (sort) {
        order = n.keys.map((_, i) => i);
        order.sort((a, b) => (n.keys[a] < n.keys[b] ? -1 : n.keys[a] > n.keys[b] ? 1 : a - b));
      }
      const inner = line(d + 1);
      put('{');
      for (let j = 0; j < len; j++) {
        const i = order ? order[j] : j;
        put(`${j ? ',' : ''}${inner}${n.raws[i]}${colon}`);
        go(n.vals[i], d + 1);
      }
      put(`${line(d)}}`);
    } else put(n.raw);
  };
  go(root, 0);
  return size > MAX_OUT ? null : out.join('');
}

const kindOf = (n: Node) =>
  n.t === 'a'
    ? 'array'
    : n.t === 'o'
      ? 'object'
      : n.t === 's'
        ? 'string'
        : n.t === 'n'
          ? 'number'
          : n.raw === 'null'
            ? 'null'
            : 'boolean';

export default defineFormula({
  title: 'JSON validator',
  summary:
    'Checks JSON syntax, locates errors, duplicate keys, and unsafe numbers, and reformats the text.',
  about:
    'Follows RFC 8259 strictly, so comments, trailing commas, single quotes, and a byte order mark are errors. Parsing stops at the first syntax error. Valid JSON is then checked for duplicate keys (compared after unescaping), whole numbers beyond ±(2^53 − 1), numbers whose decimal value changes when read as a 64-bit float and written back in shortest form, and unpaired surrogate escapes. The output keeps every literal, duplicate key, and the key order. Sorting orders keys by UTF-16 code unit, as RFC 8785 does. Lines and columns start at 1, and columns count code points. Paths are JSON Pointers. Limits: 20,000 characters, 64 levels of nesting, and the first 200 warnings listed. Formatted output over 50,000 characters is minified instead.',
  tags: [
    'json',
    'json formatter',
    'is this valid json',
    'json lint',
    'json minify',
    'pretty print',
    'duplicate keys',
    'rfc 8259',
    'json beautifier',
  ],
  sources: [
    {
      title: 'RFC 8259: The JSON Data Interchange Format',
      url: 'https://www.rfc-editor.org/rfc/rfc8259',
    },
    { title: 'RFC 7493: The I-JSON Message Format', url: 'https://www.rfc-editor.org/rfc/rfc7493' },
    {
      title: 'RFC 8785: JSON Canonicalization Scheme (key ordering)',
      url: 'https://www.rfc-editor.org/rfc/rfc8785',
    },
  ],
  inputs: {
    source: f.bulk({ label: 'JSON text', syntax: 'json', maxLength: 20000 }),
    layout: f.choice({
      label: 'Output layout',
      default: 'two',
      options: { two: '2 spaces', four: '4 spaces', tab: 'Tabs', min: 'Minified' },
    }),
    sortKeys: f.boolean({ label: 'Sort keys', default: false, advanced: true }),
  },
  outputs: {
    verdict: f.text({ label: 'Verdict' }),
    valid: f.hidden(f.boolean({ label: 'Valid JSON' })),
    error: f.optional(f.text({ label: 'Syntax error' })),
    line: f.optional(f.integer({ label: 'Error line' })),
    column: f.optional(f.integer({ label: 'Error column' })),
    warnings: f.optional(f.integer({ label: 'Warnings' })),
    issues: f.table({
      label: 'Problems found',
      max: MAX_ISSUES,
      columns: {
        kind: f.text({ label: 'Problem' }),
        line: f.integer({ label: 'Line' }),
        column: f.integer({ label: 'Column' }),
        path: f.optional(f.text({ label: 'Path' })),
        detail: f.text({ label: 'Detail' }),
      },
    }),
    output: f.code({ label: 'Reformatted JSON', syntax: 'json', maxLength: 50000 }),
    note: f.optional(f.text({ label: 'Note' })),
    rootType: f.optional(f.text({ label: 'Top-level type' })),
    depth: f.optional(f.integer({ label: 'Nesting depth' })),
    values: f.optional(f.integer({ label: 'Values' })),
  },
  compute: ({ source, layout, sortKeys }) => {
    if (!/[^ \t\r\n]/.test(source)) refuse('Enter some JSON text to check.', 'source');
    const where = locator(source);
    const issues: Issue[] = [];
    let total = 0;
    const add = (kind: string, at: number, path: string | null, detail: string) => {
      total++;
      if (issues.length < MAX_ISSUES) issues.push({ kind, at, path, detail });
    };
    const row = (x: Issue) => {
      const [line, column] = where(x.at);
      return {
        kind: x.kind,
        line,
        column,
        path: x.path === null ? null : clip(x.path, 200),
        detail: x.detail,
      };
    };
    let parsed: ReturnType<typeof parseJson>;
    try {
      parsed = parseJson(source, MAX_DEPTH, (at) =>
        add('Unpaired surrogate', at, null, 'This \\u escape is half of a surrogate pair.'),
      );
    } catch (e) {
      if (!(e instanceof JsonError)) throw e;
      if (e.deep) refuse(`${e.message} This validator stops there.`, 'source');
      const [line, column] = where(e.at);
      return {
        verdict: `Invalid at line ${line}, column ${column}`,
        valid: false,
        error: e.message,
        line,
        column,
        warnings: null,
        issues: [{ kind: 'Syntax error', line, column, path: null, detail: e.message }],
        output: '',
        note: null,
        rootType: null,
        depth: null,
        values: null,
      };
    }
    const raw = LONE.exec(source);
    if (raw)
      add(
        'Unpaired surrogate',
        raw.index + raw[0].length - 1,
        null,
        'The text holds half of a surrogate pair.',
      );

    const walk = (n: Node, path: () => string) => {
      if (n.t === 'n') {
        const p = numberIssue(n.raw);
        if (!p) return;
        const lit = clip(n.raw, 60);
        if (p.kind === 'range')
          add(
            'Out of range',
            n.at,
            path(),
            `${lit} is outside the 64-bit float range and reads as ${p.read}.`,
          );
        else if (p.kind === 'integer')
          add(
            'Unsafe integer',
            n.at,
            path(),
            `${lit} is beyond ±(2^53 − 1) and reads as ${p.read}.`,
          );
        else add('Lost precision', n.at, path(), `${lit} reads as ${p.read}.`);
      } else if (n.t === 'a') {
        let base: string | null = null;
        for (let i = 0; i < n.items.length; i++) {
          const it = n.items[i];
          if (it.t !== 's' && it.t !== 'l')
            walk(it, () => {
              base ??= path();
              return base.length > 200 ? base : child(base, i);
            });
        }
      } else if (n.t === 'o') {
        const seen = new Dict<number>();
        let base: string | null = null;
        for (let i = 0; i < n.keys.length; i++) {
          const k = n.keys[i];
          const sub = () => {
            base ??= path();
            return base.length > 200 ? base : child(base, clip(k, 250));
          };
          const first = seen.get(k);
          if (first === undefined) seen.set(k, i);
          else if (issues.length < MAX_ISSUES) {
            const [l, c] = where(n.keyAt[first]);
            add(
              'Duplicate key',
              n.keyAt[i],
              sub(),
              `"${clip(k, 60)}" first appears at line ${l}, column ${c}.`,
            );
          } else total++;
          const it = n.vals[i];
          if (it.t !== 's' && it.t !== 'l') walk(it, sub);
        }
      }
    };
    walk(parsed.root, () => '');
    issues.sort((a, b) => a.at - b.at);

    const unit =
      layout === 'two' ? '  ' : layout === 'four' ? '    ' : layout === 'tab' ? '\t' : '';
    const notes: string[] = [];
    if (total > MAX_ISSUES) notes.push(`Only ${MAX_ISSUES} of ${total} warnings are listed.`);
    let output = write(parsed.root, unit, sortKeys);
    if (output === null) {
      output = write(parsed.root, '', sortKeys)!;
      notes.push('The formatted text would pass 50,000 characters, so it is minified.');
    }
    return {
      verdict: total ? `Valid with ${plural(total, 'warning')}` : 'Valid JSON',
      valid: true,
      error: null,
      line: null,
      column: null,
      warnings: total,
      issues: issues.map(row),
      output,
      note: notes.length ? notes.join(' ') : null,
      rootType: kindOf(parsed.root),
      depth: parsed.depth,
      values: parsed.count,
    };
  },
  checks: {
    'Valid input gives parseable output': (o) => {
      if (!o.valid) return o.output === '' && o.line !== null;
      JSON.parse(o.output);
      return o.error === null;
    },
  },
  probes: [
    { source: `[${'{"a":[1,2.5,"x\\n"],"b":null},'.repeat(650)}0]`, sortKeys: true },
    { source: `[${'12345678901234567890,'.repeat(900)}0]` },
    {
      source: `{${Array.from({ length: 1800 }, (_, i) => `"k${i}":1`).join(',')}}`,
      sortKeys: true,
    },
    { source: `${'['.repeat(60)}${'1,'.repeat(4000)}1${']'.repeat(60)}`, layout: 'four' },
    { source: `1${'0'.repeat(19000)}` },
  ],
  examples: [
    {
      title: 'Order with a duplicate key and a long ID',
      inputs: {
        source:
          '{\n  "order": 1234567890123456789,\n  "total": 19.90,\n  "items": ["lamp", "bulb"],\n  "paid": true,\n  "paid": false\n}',
      },
      outputs: {
        verdict: 'Valid with 2 warnings',
        valid: true,
        warnings: 2,
        issues: [
          { kind: 'Unsafe integer', line: 2, column: 12, path: '/order' },
          { kind: 'Duplicate key', line: 6, column: 3, path: '/paid' },
        ],
        output:
          '{\n  "order": 1234567890123456789,\n  "total": 19.90,\n  "items": [\n    "lamp",\n    "bulb"\n  ],\n  "paid": true,\n  "paid": false\n}',
        depth: 2,
        values: 8,
      },
    },
    {
      title: 'Trailing comma',
      inputs: { source: '{\n  "name": "Ada",\n  "langs": ["en", "fr",]\n}' },
      outputs: { verdict: 'Invalid at line 3, column 24', valid: false, line: 3, column: 24 },
    },
    {
      title: 'RFC 8259 image example, minified',
      inputs: {
        source:
          '{\n  "Image": {\n    "Width":  800,\n    "Height": 600,\n    "Title":  "View from 15th Floor",\n    "Thumbnail": {\n      "Url":    "http://www.example.com/image/481989943",\n      "Height": 125,\n      "Width":  100\n    },\n    "Animated" : false,\n    "IDs": [116, 943, 234, 38793]\n  }\n}',
        layout: 'min',
      },
      outputs: {
        verdict: 'Valid JSON',
        output:
          '{"Image":{"Width":800,"Height":600,"Title":"View from 15th Floor","Thumbnail":{"Url":"http://www.example.com/image/481989943","Height":125,"Width":100},"Animated":false,"IDs":[116,943,234,38793]}}',
        depth: 3,
        values: 15,
      },
    },
    {
      title: 'Sorted keys and lost precision',
      inputs: {
        source: '{"zeta": 0.1000000000000000055511151231257827, "alpha": 1e400, "10": [], "9": {}}',
        layout: 'min',
        sortKeys: true,
      },
      outputs: {
        warnings: 2,
        issues: [
          { kind: 'Lost precision', path: '/zeta' },
          { kind: 'Out of range', path: '/alpha' },
        ],
        output: '{"10":[],"9":{},"alpha":1e400,"zeta":0.1000000000000000055511151231257827}',
      },
    },
  ],
  refusals: [{ inputs: { source: '   ' }, message: 'Enter some JSON' }],
});
