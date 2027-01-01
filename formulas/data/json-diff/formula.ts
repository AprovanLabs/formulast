import { defineFormula, f, type Json, type JsonObject, plural, refuse } from 'formulast';
import { clip, equal, preview } from '../_shared/w1-json-core';
import { apply, diff } from './diff';

const MAX_ROWS = 300;

const many = (n: number, shift: number) =>
  Array.from({ length: n }, (_, i) => (i * 7 + shift) % 50);
const recs = (n: number, rev: boolean) =>
  Array.from({ length: n }, (_, i) => ({ id: rev ? n - 1 - i : i, v: rev ? i % 3 : 0 }));

export default defineFormula({
  title: 'JSON diff',
  summary:
    'Lists the structural differences between two JSON documents and writes a JSON Patch from one to the other.',
  about:
    'Compares values regardless of object key order. By default array items are compared position by position. Aligning finds the longest common subsequence of identical items, so an insertion does not mark everything after it as changed; leftover items between two matches are paired in order. Matching by key pairs objects whose key holds the same string or number and reports reordering as moves. Arrays where some item lacks a unique key fall back to aligning, and arrays too large to align fall back to positions, with a note. Paths are JSON Pointers into each document; an empty path is the whole document. The patch uses add, remove, replace, and move; heavily reordered arrays re-add moved items. Numbers compare as 64-bit floats. Limits: 20,000 characters per document, 1,000 patch operations, and 300 listed rows.',
  tags: [
    'json',
    'json diff',
    'compare json',
    'json patch',
    'rfc 6902',
    'json pointer',
    'what changed in this json',
    'diff',
  ],
  sources: [
    {
      title: 'RFC 6902: JavaScript Object Notation (JSON) Patch',
      url: 'https://www.rfc-editor.org/rfc/rfc6902',
    },
    {
      title: 'RFC 6901: JavaScript Object Notation (JSON) Pointer',
      url: 'https://www.rfc-editor.org/rfc/rfc6901',
    },
  ],
  inputs: {
    before: f.json({ label: 'Original JSON', maxLength: 20000 }),
    after: f.json({ label: 'Changed JSON', maxLength: 20000 }),
    arrays: f.choice({
      label: 'Compare arrays',
      default: 'index',
      options: {
        index: 'By position',
        align: 'Align matching items',
        key: 'Match objects by key',
      },
    }),
    matchKey: f.text({
      label: 'Key property',
      help: 'Property holding a unique string or number in each object, such as id.',
      default: 'id',
      maxLength: 100,
      when: { arrays: 'key' },
    }),
  },
  outputs: {
    count: f.integer({ label: 'Differences' }),
    added: f.integer({ label: 'Added' }),
    removed: f.integer({ label: 'Removed' }),
    changed: f.integer({ label: 'Changed' }),
    moved: f.optional(f.integer({ label: 'Moved' })),
    note: f.optional(f.text({ label: 'Note' })),
    changes: f.table({
      label: 'Changes',
      max: MAX_ROWS,
      columns: {
        change: f.text({ label: 'Change' }),
        pathBefore: f.optional(f.text({ label: 'Path before' })),
        pathAfter: f.optional(f.text({ label: 'Path after' })),
        oldValue: f.optional(f.text({ label: 'Before' })),
        newValue: f.optional(f.text({ label: 'After' })),
      },
    }),
    patchText: f.code({ label: 'JSON Patch', syntax: 'json', maxLength: 50000 }),
    patch: f.hidden(f.json({ label: 'JSON Patch operations', shape: 'array' })),
  },
  compute: ({ before, after, arrays, matchKey }) => {
    if (arrays === 'key' && !matchKey)
      refuse('Name the property that identifies each item.', 'matchKey');
    const r = diff(before, after, arrays, matchKey);
    const tally = { added: 0, removed: 0, changed: 0, moved: 0 };
    for (const c of r.changes) tally[c.kind]++;
    const notes: string[] = [];
    if (r.unkeyed)
      notes.push(
        `${plural(r.unkeyed, 'array')} lacked a unique "${clip(matchKey, 40)}" on every item and ${r.unkeyed === 1 ? 'was' : 'were'} aligned instead.`,
      );
    if (r.unaligned)
      notes.push(
        `${plural(r.unaligned, 'array')} ${r.unaligned === 1 ? 'was' : 'were'} too large to align and compared by position.`,
      );
    if (r.changes.length > MAX_ROWS)
      notes.push(
        `The table lists the first ${MAX_ROWS} of ${r.changes.length} differences; the patch has them all.`,
      );
    const show = (v: Json | undefined) => (v === undefined ? null : preview(v, 100));
    const path = (p: string | null) => (p === null ? null : clip(p, 150));
    let patchText = JSON.stringify(r.ops, null, 2);
    if (patchText.length > 50000) patchText = JSON.stringify(r.ops);
    return {
      count: r.changes.length,
      added: tally.added,
      removed: tally.removed,
      changed: tally.changed,
      moved: arrays === 'key' ? tally.moved : null,
      note: notes.length ? notes.join(' ') : null,
      changes: r.changes.slice(0, MAX_ROWS).map((c) => ({
        change: c.kind,
        pathBefore: path(c.from),
        pathAfter: path(c.to),
        oldValue: show(c.before),
        newValue: show(c.after),
      })),
      patchText,
      patch: r.ops,
    };
  },
  checks: {
    'The patch turns the original into the changed document': (o, i) =>
      equal(apply(i.before, o.patch as JsonObject[]), i.after),
    'Counts add up': (o) => o.count === o.added + o.removed + o.changed + (o.moved ?? 0),
  },
  probes: [
    { before: many(200, 0), after: many(200, 3), arrays: 'align' },
    { before: recs(300, false), after: recs(300, true), arrays: 'key' },
    { before: many(1500, 0), after: many(1500, 0).map((v, i) => (i % 5 ? v : -1)) },
    {
      before: Object.fromEntries(Array.from({ length: 800 }, (_, i) => [`k${i}`, [i]])),
      after: Object.fromEntries(Array.from({ length: 800 }, (_, i) => [`k${i}`, [i % 4 ? i : 0]])),
    },
  ],
  examples: [
    {
      title: 'Service config update',
      inputs: {
        before: { name: 'api', replicas: 2, debug: true, ports: [80, 443], env: { region: 'us' } },
        after: {
          name: 'api',
          replicas: 3,
          ports: [80, 443, 8080],
          env: { region: 'us', tier: 'prod' },
        },
      },
      outputs: {
        count: 4,
        added: 2,
        removed: 1,
        changed: 1,
        patch: [
          { op: 'replace', path: '/replicas', value: 3 },
          { op: 'remove', path: '/debug' },
          { op: 'add', path: '/ports/2', value: 8080 },
          { op: 'add', path: '/env/tier', value: 'prod' },
        ],
      },
    },
    {
      title: 'Inserting into an array (RFC 6902 A.2)',
      inputs: {
        before: { foo: ['bar', 'baz'] },
        after: { foo: ['bar', 'qux', 'baz'] },
        arrays: 'align',
      },
      outputs: { count: 1, patch: [{ op: 'add', path: '/foo/1', value: 'qux' }] },
    },
    {
      title: 'Removing from an array (RFC 6902 A.4)',
      inputs: {
        before: { foo: ['bar', 'qux', 'baz'] },
        after: { foo: ['bar', 'baz'] },
        arrays: 'align',
      },
      outputs: { count: 1, patch: [{ op: 'remove', path: '/foo/1' }] },
    },
    {
      title: 'Records matched by id',
      inputs: {
        before: [
          { id: 1, name: 'Ada', role: 'dev' },
          { id: 2, name: 'Lin', role: 'ops' },
          { id: 3, name: 'Sam', role: 'qa' },
        ],
        after: [
          { id: 3, name: 'Sam', role: 'qa' },
          { id: 1, name: 'Ada', role: 'lead' },
          { id: 2, name: 'Lin', role: 'ops' },
          { id: 4, name: 'Kim', role: 'dev' },
        ],
        arrays: 'key',
        matchKey: 'id',
      },
      outputs: {
        count: 3,
        patch: [
          { op: 'move', from: '/2', path: '/0' },
          { op: 'replace', path: '/1/role', value: 'lead' },
          { op: 'add', path: '/3', value: { id: 4, name: 'Kim', role: 'dev' } },
        ],
      },
    },
    {
      title: 'Escaped keys and reordered members',
      inputs: { before: { '/': 9, '~1': 10 }, after: { '~1': 11, '/': 8 } },
      outputs: {
        patch: [
          { op: 'replace', path: '/~1', value: 8 },
          { op: 'replace', path: '/~01', value: 11 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { before: [], after: [], arrays: 'key', matchKey: '' },
      message: 'Name the property',
    },
  ],
});
