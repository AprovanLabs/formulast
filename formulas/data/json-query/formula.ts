import { defineFormula, f, type Json, refuse } from 'formulast';
import {
  clip,
  depthOf,
  has,
  indexOf,
  isObj,
  parsePointer,
  preview,
  unfragment,
} from '../_shared/w1-json-core';
import { type PathNode, pathOf, runQuery } from './jsonpath';

const MAX_FOUND = 1000;
const MAX_CHARS = 40000;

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
    bicycle: { color: 'red', price: 399 },
  },
};

function pointer(q: string, doc: Json): { found: PathNode[]; notes: string[] } {
  let p: string | null = q;
  if (q[0] === '#') {
    p = unfragment(q.slice(1));
    if (p === null) refuse('The URI fragment has malformed percent-encoding.', 'query');
  }
  const ts = parsePointer(p);
  if (typeof ts === 'string') refuse(ts, 'query');
  let n: PathNode = { v: doc, up: null, k: '' };
  for (const t of ts) {
    const v = n.v;
    if (Array.isArray(v) && indexOf(t, v.length) >= 0) {
      const j = Number(t);
      n = { v: v[j], up: n, k: j };
    } else if (isObj(v) && has(v, t)) n = { v: v[t], up: n, k: t };
    else return { found: [], notes: [`The pointer does not resolve at "${clip(t, 60)}".`] };
  }
  return { found: [n], notes: [] };
}

const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: i, name: `item-${i}`, tags: ['a', 'b'] }));

export default defineFormula({
  title: 'JSON query',
  summary:
    'Extracts values and their paths from a JSON document with a JSONPath or JSON Pointer query.',
  about:
    'Runs RFC 9535 JSONPath: names, wildcards, negative indexes, slices, selector lists, descendants, and filters with comparisons, &&, ||, !, existence tests, and the functions length, count, match, search, and value. Other dialects, such as script expressions or =~, are refused. match and search take I-Regexp (RFC 9485), where ^ and $ are literal and \\d, \\w, and \\s do not exist; an invalid pattern matches nothing, as the standard requires, with a note. A query starting with / or # is an RFC 6901 JSON Pointer; choose JSON Pointer for the empty pointer. Paths are normalized; integer-like keys come first. Numbers are 64-bit floats. Limits: 30,000 characters of JSON, 1,000 matches, and 50,000 work steps. A typical pattern costs about one step per character, so one pass over a full document fits; nested filters, many distinct patterns, or intricate repetitions can exceed it.',
  tags: [
    'json',
    'jsonpath',
    'json pointer',
    'rfc 9535',
    'rfc 6901',
    'query json',
    'extract json value',
    'how to get a value from json',
  ],
  sources: [
    {
      title: 'RFC 9535: JSONPath: Query Expressions for JSON',
      url: 'https://www.rfc-editor.org/rfc/rfc9535',
    },
    { title: 'RFC 9485: I-Regexp', url: 'https://www.rfc-editor.org/rfc/rfc9485' },
    {
      title: 'RFC 6901: JavaScript Object Notation (JSON) Pointer',
      url: 'https://www.rfc-editor.org/rfc/rfc6901',
    },
  ],
  inputs: {
    data: f.json({ label: 'JSON document', maxLength: 30000 }),
    query: f.text({
      label: 'Query',
      maxLength: 1000,
      help: 'A JSONPath such as $.items[?@.price < 10].name, or a JSON Pointer such as /items/0/name.',
    }),
    language: f.choice({
      label: 'Query language',
      default: 'auto',
      advanced: true,
      options: { auto: 'Detect from the query', jsonpath: 'JSONPath', pointer: 'JSON Pointer' },
    }),
  },
  outputs: {
    count: f.integer({ label: 'Matches' }),
    note: f.optional(f.text({ label: 'Note' })),
    matches: f.table({
      label: 'Matched nodes',
      max: MAX_FOUND,
      columns: { path: f.text({ label: 'Path' }), value: f.text({ label: 'Value' }) },
    }),
    values: f.json({ label: 'Matched values', shape: 'array' }),
    paths: f.hidden(
      f.list({ label: 'Normalized paths', of: f.text({ label: 'Path' }), max: MAX_FOUND }),
    ),
    used: f.hidden(f.text({ label: 'Language used' })),
  },
  compute: ({ data, query, language }) => {
    let lang = language;
    if (lang === 'auto') {
      if (query[0] === '$') lang = 'jsonpath';
      else if (query[0] === '/' || query[0] === '#') lang = 'pointer';
      else
        refuse(
          query.trim() === ''
            ? 'Enter a query, such as $.items[*] or /items/0.'
            : 'Start a JSONPath query with "$" or a JSON Pointer with "/".',
          'query',
        );
    }
    const r = lang === 'pointer' ? pointer(query, data) : runQuery(query, data, 'query');
    if (r.found.length > MAX_FOUND)
      refuse(
        `The query matched ${r.found.length} nodes; the limit is ${MAX_FOUND}. Narrow the query.`,
        'query',
      );
    let size = 0;
    const values: Json[] = [];
    const paths: string[] = [];
    const matches: { path: string; value: string }[] = [];
    for (const n of r.found) {
      const text = JSON.stringify(n.v);
      const path = pathOf(n);
      size += text.length + path.length;
      if (size > MAX_CHARS)
        refuse('The matched values are too large to return together. Narrow the query.', 'query');
      if (depthOf(n.v) > 15)
        refuse(
          'A matched value nests 16 levels, too deep to return inside a list. Select something inside it.',
          'query',
        );
      values.push(n.v);
      paths.push(path);
      matches.push({ path: clip(path, 200), value: preview(n.v, 120) });
    }
    return {
      count: values.length,
      note: r.notes.length ? r.notes.join(' ') : null,
      matches,
      values,
      paths,
      used: lang,
    };
  },
  checks: {
    'One path per value': (o) => o.count === o.values.length && o.count === o.paths.length,
  },
  probes: [
    {
      data: Array.from({ length: 800 }, (_, i) => ({ name: `customer-${i}@example.com` })),
      query: "$[?match(@.name, '[a-z]+-[0-9]+@example\\\\.com')]",
    },
    { data: rows(500), query: '$..*' },
    { data: rows(500), query: "$[?@.id > 100 && search(@.name, '[0-9]{2}$|9')].name" },
    { data: rows(500), query: '$[?count($[?@.id < 5]) > 2 && value($[0].id) == 0]' },
    { data: rows(400), query: '$..*..*..*' },
    { data: ['a'.repeat(5000)], query: "$[?match(@, '(a|aa)*b')]" },
    { data: Array.from({ length: 300 }, (_, i) => `(a|b)*c${i}`), query: '$[?match(@, @)]' },
  ],
  examples: [
    {
      title: 'Books cheaper than 10',
      inputs: { data: store, query: '$.store.book[?@.price < 10].title' },
      outputs: {
        count: 2,
        values: ['Sayings of the Century', 'Moby Dick'],
        paths: ["$['store']['book'][0]['title']", "$['store']['book'][2]['title']"],
      },
    },
    {
      title: 'Every price in the store',
      inputs: { data: store, query: '$.store..price' },
      outputs: { count: 5, values: [8.95, 12.99, 8.99, 22.99, 399] },
    },
    {
      title: 'Reversed slice (RFC 9535)',
      inputs: { data: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], query: '$[5:1:-2]' },
      outputs: { values: ['f', 'd'], paths: ['$[5]', '$[3]'] },
    },
    {
      title: 'Filter with functions',
      inputs: {
        data: store,
        query: "$.store.book[?search(@.author, 'Waugh|Rees') && length(@.title) > 16].author",
      },
      outputs: { values: ['Nigel Rees'] },
    },
    {
      title: 'JSON Pointer with escaping (RFC 6901)',
      inputs: { data: { foo: ['bar', 'baz'], 'a/b': 1, 'm~n': 8 }, query: '/a~1b' },
      outputs: { values: [1], paths: ["$['a/b']"], used: 'pointer' },
    },
    {
      title: 'Empty pointer selects everything',
      inputs: { data: { foo: ['bar', 'baz'] }, query: '', language: 'pointer' },
      outputs: { values: [{ foo: ['bar', 'baz'] }], paths: ['$'] },
    },
  ],
  refusals: [
    { inputs: { data: store, query: '$.store.book[(@.length-1)]' }, message: 'script expressions' },
    { inputs: { data: store, query: '$[?@.a.* == 1]' }, message: 'singular query' },
  ],
});
