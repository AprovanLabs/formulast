import { check, defineFormula, f, type Json } from 'formulast';
import { clip, jsonSize } from '../_shared/w1-text-util';
import { type Budget, diff, type Run } from './myers';

const MOST = 15000;
const WORK = 60000;
const MOST_ROWS = 300;
const MOST_SPANS = 1500;

type Mode = 'line' | 'word' | 'character';

/** Compared items as ids, with where each starts in the text and a final end offset. */
type Side = { ids: Int32Array; from: Int32Array };

const WORDS = /[\p{L}\p{M}\p{N}_]+|\s+|[\s\S]/gu;
const SPACE = /^\s+$/;
const WIDE = /[\u0080-\uffff]/;

function linesOf(s: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    let j = s.indexOf('\n', i);
    j = j < 0 ? s.length : j + 1;
    out.push(s.slice(i, j));
    i = j;
  }
  return out;
}

const WIDE_SPACE = /^\s$/;

function characters(s: string, noSpace: boolean, noCase: boolean): Side {
  const ids = new Int32Array(s.length);
  const from = new Int32Array(s.length + 1);
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const at = i;
    let c = s.charCodeAt(i);
    if (c < 128) {
      if (noSpace && (c === 32 || (c >= 9 && c <= 13))) continue;
      if (noCase && c >= 65 && c <= 90) c += 32;
    } else {
      if (c >= 0xd800 && c <= 0xdbff) {
        c = s.codePointAt(i)!;
        if (c > 0xffff) i++;
      }
      if (noSpace && WIDE_SPACE.test(s[at])) continue;
      if (noCase) {
        const low = String.fromCodePoint(c).toLowerCase();
        const l = low.codePointAt(0)!;
        if (low.length === (l > 0xffff ? 2 : 1)) c = l;
      }
    }
    ids[n] = c;
    from[n++] = at;
  }
  if (n) from[0] = 0;
  from[n] = s.length;
  return { ids: ids.subarray(0, n), from };
}

function prepare(a: string, b: string, mode: Mode, noSpace: boolean, noCase: boolean) {
  if (mode === 'character')
    return {
      A: characters(a, noSpace, noCase),
      B: characters(b, noSpace, noCase),
      ids: WIDE.test(a) || WIDE.test(b) ? 0x110000 : 128,
    };
  // Prefixed keys on a plain object avoid inherited names and stay fast in QuickJS.
  const table: Record<string, number | undefined> = {};
  let count = 0;
  const side = (s: string): Side => {
    const parts = mode === 'line' ? linesOf(s) : (s.match(WORDS) ?? []);
    const ids = new Int32Array(parts.length);
    const from = new Int32Array(parts.length + 1);
    let n = 0;
    let at = 0;
    for (let i = 0; i < parts.length; i++) {
      let k = parts[i];
      const start = at;
      at += k.length;
      if (noSpace) {
        if (mode === 'line') k = k.replace(/\s+/g, '');
        else if (SPACE.test(k)) continue;
      }
      if (noCase) k = k.toLowerCase();
      const key = `_${k}`;
      let id = table[key];
      if (id === undefined) {
        id = count++;
        table[key] = id;
      }
      ids[n] = id;
      from[n++] = start;
    }
    // Whitespace left out of the comparison stays with the item before it.
    if (n) from[0] = 0;
    from[n] = s.length;
    return { ids: ids.subarray(0, n), from };
  };
  const A = side(a);
  const B = side(b);
  return { A, B, ids: count };
}

function compare(
  a: string,
  b: string,
  mode: Mode,
  noSpace: boolean,
  noCase: boolean,
  budget: Budget,
) {
  const { A, B, ids } = prepare(a, b, mode, noSpace, noCase);
  return { A, B, runs: diff(A.ids, B.ids, ids, budget) };
}

const range = (start: number, n: number) =>
  n === 1 ? `${start + 1}` : `${n ? start + 1 : start},${n}`;
const patchLine = (sign: string, l: string) =>
  l.endsWith('\n') ? sign + l : `${sign}${l}\n\\ No newline at end of file\n`;

/** A unified diff with `context` lines around each change. */
function unified(a: string[], b: string[], runs: Run[], context: number, name: string): string {
  // Flatten into edits with their positions.
  const edits: { i: number; j: number; del: number; ins: number }[] = [];
  let i = 0;
  let j = 0;
  for (const r of runs) {
    if (!r.same) edits.push({ i, j, del: r.del, ins: r.ins });
    i += r.same + r.del;
    j += r.same + r.ins;
  }
  if (!edits.length) return '';
  const out = [`--- a/${name}\n+++ b/${name}\n`];
  let e = 0;
  while (e < edits.length) {
    let last = e;
    while (
      last + 1 < edits.length &&
      edits[last + 1].i - (edits[last].i + edits[last].del) <= 2 * context
    )
      last++;
    const first = edits[e];
    const end = edits[last];
    const lead = Math.min(context, first.i);
    const tail = Math.min(context, a.length - (end.i + end.del));
    const i0 = first.i - lead;
    const j0 = first.j - lead;
    const i1 = end.i + end.del + tail;
    const j1 = end.j + end.ins + tail;
    out.push(`@@ -${range(i0, i1 - i0)} +${range(j0, j1 - j0)} @@\n`);
    let at = i0;
    for (; e <= last; e++) {
      const d = edits[e];
      for (; at < d.i; at++) out.push(patchLine(' ', a[at]));
      for (const stop = at + d.del; at < stop; at++) out.push(patchLine('-', a[at]));
      for (let k = d.j; k < d.j + d.ins; k++) out.push(patchLine('+', b[k]));
    }
    for (; at < i1; at++) out.push(patchLine(' ', a[at]));
  }
  return out.join('');
}

/** 1-based line of an offset; offsets must not go backwards. */
function lineCounter(s: string) {
  let line = 1;
  let next = s.indexOf('\n');
  return (to: number) => {
    while (next >= 0 && next < to) {
      line++;
      next = s.indexOf('\n', next + 1);
    }
    return line;
  };
}

const shown = (t: string, mode: Mode) =>
  clip(mode === 'line' && t.endsWith('\n') ? t.slice(0, -1) : t, 200);

const BEFORE =
  'server:\n  host: localhost\n  port: 8080\n  debug: true\ndatabase:\n  name: shop\n  pool: 5\n  timeout: 30\nlogging:\n  level: info\n';
const AFTER =
  'server:\n  host: localhost\n  port: 443\n  debug: false\ndatabase:\n  name: shop\n  pool: 5\n  timeout: 30\nlogging:\n  level: info\n  file: app.log\n';

export default defineFormula({
  title: 'Text diff',
  summary: 'Finds what changed between two texts by line, word, or character and writes a patch.',
  about:
    "Uses Myers' algorithm to find a shortest set of insertions and deletions. A replaced item counts as one removal and one addition. Lines end at a line feed, so a missing final newline is a difference. Words are runs of letters, digits, and underscores; each run of whitespace and each other symbol is its own item. Characters are Unicode code points. Ignoring whitespace drops all whitespace from the comparison, like diff -w. The unified patch is always an exact line-by-line patch that turns the original into the changed text, whatever the settings; apply it with patch or git apply. Each text holds up to 15,000 characters, and texts with very many interleaved differences are refused. The table lists the first 300 changes.",
  tags: [
    'diff checker',
    'compare text',
    'text tools',
    'text compare',
    'unified diff',
    'patch',
    'myers diff',
    'difference between two texts',
  ],
  sources: [
    {
      title: 'E. Myers, An O(ND) Difference Algorithm and Its Variations (1986)',
      url: 'https://doi.org/10.1007/BF01840446',
    },
    {
      title: 'GNU diffutils manual: Detailed Description of Unified Format',
      url: 'https://www.gnu.org/software/diffutils/manual/html_node/Detailed-Unified.html',
    },
  ],
  inputs: {
    original: f.bulk({ label: 'Original', maxLength: MOST }),
    changed: f.bulk({ label: 'Changed', maxLength: MOST }),
    compareBy: f.choice({
      label: 'Compare by',
      options: { line: 'Line', word: 'Word', character: 'Character' },
      default: 'line',
    }),
    ignoreWhitespace: f.boolean({
      label: 'Ignore whitespace',
      default: false,
      help: 'Leaves all spaces, tabs, and line breaks out of the comparison. The patch stays exact.',
    }),
    ignoreCase: f.boolean({
      label: 'Ignore case',
      default: false,
      help: 'Treats upper and lower case as equal. The patch stays exact.',
    }),
    context: f.integer({
      label: 'Context lines in patch',
      min: 1,
      max: 10,
      default: 3,
      advanced: true,
      help: 'Unchanged lines shown around each change.',
    }),
    fileName: f.text({
      label: 'File name in patch',
      help: 'A relative path. Redundant "./" parts and doubled slashes are dropped.',
      maxLength: 100,
      default: 'file.txt',
      advanced: true,
    }),
  },
  outputs: {
    edits: f.integer({ label: 'Edits', help: 'Items removed plus items added.' }),
    added: f.integer({
      label: 'Lines added',
      follows: {
        compareBy: { word: { label: 'Words added' }, character: { label: 'Characters added' } },
      },
    }),
    removed: f.integer({
      label: 'Lines removed',
      follows: {
        compareBy: {
          word: { label: 'Words removed' },
          character: { label: 'Characters removed' },
        },
      },
    }),
    unchanged: f.integer({
      label: 'Lines unchanged',
      follows: {
        compareBy: {
          word: { label: 'Words unchanged' },
          character: { label: 'Characters unchanged' },
        },
      },
    }),
    similarity: f.percent({
      label: 'Similarity',
      decimals: 1,
      help: 'Twice the unchanged items divided by the items in both texts.',
    }),
    notice: f.optional(f.text({ label: 'Note' })),
    patch: f.code({ label: 'Unified patch', syntax: 'diff', maxLength: 50000 }),
    changes: f.table({
      label: 'Changes',
      max: MOST_ROWS,
      columns: {
        kind: f.choice({
          label: 'Change',
          options: { insert: 'Added', delete: 'Removed', replace: 'Replaced' },
        }),
        originalLine: f.integer({ label: 'Original line' }),
        changedLine: f.integer({ label: 'New line' }),
        before: f.text({ label: 'Before' }),
        after: f.text({ label: 'After' }),
      },
    }),
    spans: f.hidden(
      f.json({
        label: 'Change spans',
        shape: 'array',
        help: 'Each change as [originalStart, originalEnd, changedStart, changedEnd, removed, added], with 0-based UTF-16 offsets.',
      }),
    ),
  },
  compute: ({ original, changed, compareBy, ignoreWhitespace, ignoreCase, context, fileName }) => {
    const given = fileName.trim() || 'file.txt';
    const parts = given.split('/');
    // Drop "." and empty segments, which git apply rejects or rewrites.
    const kept = parts.filter((p) => p && p !== '.');
    check(
      /^[\w.\-/]+$/.test(given) &&
        !given.startsWith('/') &&
        !given.endsWith('/') &&
        kept.length > 0 &&
        !kept.some((p) => p === '..' || /^\.git\.*$/i.test(p)),
      'Use a relative file name of letters, digits, dots, dashes, underscores, and slashes, outside .git and without "..".',
      'fileName',
    );
    const name = kept.join('/');
    const budget = { left: WORK };
    const { A, B, runs } = compare(
      original,
      changed,
      compareBy,
      ignoreWhitespace,
      ignoreCase,
      budget,
    );

    let patch: string;
    if (original === changed) patch = '';
    else {
      const exact =
        compareBy === 'line' && !ignoreWhitespace && !ignoreCase
          ? runs
          : compare(original, changed, 'line', false, false, budget).runs;
      patch = unified(linesOf(original), linesOf(changed), exact, context, name);
    }
    check(
      patch.length * 6 < 100000 || jsonSize(patch) <= 100000,
      'The patch is too large. Compare shorter parts.',
    );

    let added = 0;
    let removed = 0;
    let unchanged = 0;
    let i = 0;
    let j = 0;
    let count = 0;
    const lineA = lineCounter(original);
    const lineB = lineCounter(changed);
    const changes: {
      kind: 'insert' | 'delete' | 'replace';
      originalLine: number;
      changedLine: number;
      before: string;
      after: string;
    }[] = [];
    const spans: Json[] = [];
    for (const r of runs) {
      if (r.same) {
        unchanged += r.same;
        i += r.same;
        j += r.same;
        continue;
      }
      removed += r.del;
      added += r.ins;
      count++;
      const a0 = A.from[i];
      const a1 = A.from[i + r.del];
      const b0 = B.from[j];
      const b1 = B.from[j + r.ins];
      if (count <= MOST_SPANS) spans.push([a0, a1, b0, b1, r.del, r.ins]);
      if (count <= MOST_ROWS)
        changes.push({
          kind: r.del && r.ins ? 'replace' : r.del ? 'delete' : 'insert',
          originalLine: lineA(a0),
          changedLine: lineB(b0),
          before: shown(original.slice(a0, a1), compareBy),
          after: shown(changed.slice(b0, b1), compareBy),
        });
      i += r.del;
      j += r.ins;
    }
    const notes: string[] = [];
    if (count > MOST_ROWS)
      notes.push(`The table shows the first ${MOST_ROWS} of ${count} changes.`);
    if (!count && patch)
      notes.push(
        'The texts differ only in ignored whitespace or case. The patch still records it.',
      );
    const all = A.ids.length + B.ids.length;
    return {
      edits: added + removed,
      added,
      removed,
      unchanged,
      similarity: all ? (200 * unchanged) / all : 100,
      notice: notes.length ? notes.join(' ') : null,
      patch,
      changes,
      spans,
    };
  },
  checks: {
    'Edits add up': (o) => o.edits === o.added + o.removed,
    'Spans are ordered': (o, i) => {
      let a = 0;
      let b = 0;
      for (const s of o.spans as number[][]) {
        if (s[0] < a || s[2] < b || s[1] < s[0] || s[3] < s[2]) return false;
        a = s[1];
        b = s[3];
      }
      return a <= i.original.length && b <= i.changed.length;
    },
    'A patch exists when texts differ': (o, i) => (o.patch === '') === (i.original === i.changed),
  },
  probes: [
    { original: 'ab'.repeat(7000), changed: 'ba'.repeat(7000), compareBy: 'character' },
    { original: 'abcab'.repeat(3000), changed: 'cbabc'.repeat(3000), compareBy: 'character' },
    { original: 'a b c '.repeat(2500), changed: 'b c a '.repeat(2500), compareBy: 'word' },
    { original: 'a\nb\n'.repeat(3700), changed: 'b\na\n'.repeat(3700) },
    { original: 'a\n'.repeat(7000), changed: 'a\n\n'.repeat(4000) },
  ],
  examples: [
    {
      title: 'Edited config file',
      inputs: { original: BEFORE, changed: AFTER, fileName: 'config.yaml' },
      outputs: {
        edits: 5,
        added: 3,
        removed: 2,
        unchanged: 8,
        patch:
          '--- a/config.yaml\n+++ b/config.yaml\n@@ -1,10 +1,11 @@\n server:\n   host: localhost\n-  port: 8080\n-  debug: true\n+  port: 443\n+  debug: false\n database:\n   name: shop\n   pool: 5\n   timeout: 30\n logging:\n   level: info\n+  file: app.log\n',
        changes: [
          { kind: 'replace', originalLine: 3, changedLine: 3 },
          { kind: 'insert', originalLine: 11, changedLine: 11 },
        ],
      },
    },
    {
      title: 'Reworded sentence',
      inputs: {
        original: 'The meeting is on Tuesday at noon.',
        changed: 'The meeting is on Thursday at noon sharp.',
        compareBy: 'word',
      },
      outputs: { added: 3, removed: 1, unchanged: 13 },
    },
    {
      title: "Myers' ABCABBA example",
      inputs: { original: 'ABCABBA', changed: 'CBABAC', compareBy: 'character' },
      outputs: { edits: 5, added: 2, removed: 3, unchanged: 4 },
    },
    {
      title: 'Only spacing and case changed',
      inputs: {
        original: 'Total:  42\nStatus: OK\n',
        changed: 'total: 42\nstatus: ok\n',
        ignoreWhitespace: true,
        ignoreCase: true,
      },
      outputs: { edits: 0, unchanged: 2, similarity: 100 },
    },
    {
      title: 'Missing final newline',
      inputs: { original: 'alpha\nbeta', changed: 'alpha\ngamma\n', context: 1 },
      outputs: {
        patch:
          '--- a/file.txt\n+++ b/file.txt\n@@ -1,2 +1,2 @@\n alpha\n-beta\n\\ No newline at end of file\n+gamma\n',
      },
    },
  ],
  refusals: [
    { inputs: { original: 'a', changed: 'b', fileName: '../secret' }, message: 'file name' },
  ],
});
