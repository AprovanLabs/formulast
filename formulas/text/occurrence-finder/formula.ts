import { check, defineFormula, f } from 'formulast';
import { locator, splitsPair } from '../_shared/w1-text-util';

const MOST_TERMS = 20;
const MOST_TERM = 100;
const MOST_ROWS = 500;
const MOST_WORK = 1_000_000;

// Characters whose simple case fold differs from their lowercase form.
const ODD =
  /\u0345|[\u00b5\u0131\u017f\u03a3\u03c2\u03d0\u03d1\u03d5\u03d6\u03f0\u03f1\u03f5\u1c80-\u1c88\u1e9b\u1fbe]/g;

/** Folds case one code point at a time, keeping every offset where it was. */
function fold(s: string): string {
  // U+0130 is the one character whose lowercase form is longer, so it stays as it is.
  return s
    .replace(ODD, (c) => c.toUpperCase().toLowerCase())
    .split('\u0130')
    .map((part) => part.toLowerCase())
    .join('\u0130');
}

const WORD = '[\\p{L}\\p{M}\\p{N}_]';
const escapeRe = (s: string) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

function around(s: string, a: number, b: number) {
  let from = Math.max(0, a - 30);
  let to = Math.min(s.length, b + 30);
  if (splitsPair(s, from)) from--;
  if (splitsPair(s, to)) to++;
  const flat = (t: string) => t.replace(/[\r\n\t]/g, ' ');
  return `${from > 0 ? '…' : ''}${flat(s.slice(from, a))}[${flat(s.slice(a, b))}]${flat(s.slice(b, to))}${to < s.length ? '…' : ''}`;
}

export default defineFormula({
  title: 'Occurrence finder',
  summary: 'Counts how often a character, word, or phrase appears in a text and shows where.',
  about:
    'Searches for each term exactly as written, spaces included, with one term per line. Put up to 20 terms of up to 100 characters each. Case matters unless you ignore it; ignoring case folds each character on its own, so ß does not match SS. Whole words only requires that no letter, digit, accent mark, or underscore touches either end of a match. By default a match cannot reuse characters of the one before, so "aa" occurs twice in "aaaaa"; with overlaps allowed it occurs four times. Terms are counted independently and repeats are dropped. Lines and columns start at 1 and columns count Unicode code points. The offset starts at 0 and counts UTF-16 units, as JavaScript does. Counts are always complete; the table lists the first 500 locations in reading order.',
  tags: [
    'occurrence counter',
    'count occurrences',
    'text tools',
    'find in text',
    'character counter',
    'keyword count',
    'substring search',
    'how often does a word appear',
  ],
  inputs: {
    text: f.bulk({ label: 'Text', maxLength: 20000 }),
    terms: f.text({
      label: 'Find',
      multiline: true,
      maxLength: 2100,
      help: 'One character, word, or phrase per line. Spaces at either end are part of the search.',
    }),
    ignoreCase: f.boolean({ label: 'Ignore case', default: false }),
    wholeWord: f.boolean({
      label: 'Whole words only',
      default: false,
      help: 'Skips matches with a letter, digit, or underscore directly before or after them.',
    }),
    overlap: f.boolean({
      label: 'Count overlapping matches',
      default: false,
      help: 'Counts "ana" twice in "banana".',
    }),
  },
  outputs: {
    total: f.integer({ label: 'Occurrences' }),
    counts: f.table({
      label: 'Count per term',
      columns: { term: f.text({ label: 'Term' }), count: f.integer({ label: 'Count' }) },
    }),
    notice: f.optional(f.text({ label: 'Note' })),
    locations: f.table({
      label: 'Locations',
      max: MOST_ROWS,
      columns: {
        term: f.text({ label: 'Term' }),
        line: f.integer({ label: 'Line' }),
        column: f.integer({ label: 'Column' }),
        offset: f.integer({
          label: 'Offset',
          help: 'Position from 0 in UTF-16 units.',
          grouping: false,
        }),
        context: f.text({ label: 'Context' }),
      },
    }),
  },
  compute: ({ text, terms, ignoreCase, wholeWord, overlap }) => {
    const norm = ignoreCase ? fold : (s: string) => s;
    const list: string[] = [];
    const keys: string[] = [];
    for (const t of terms.split(/\r\n|\r|\n/)) {
      if (!t) continue;
      check(t.length <= MOST_TERM, `Keep each term to ${MOST_TERM} characters.`, 'terms');
      const k = norm(t);
      if (keys.includes(k)) continue;
      list.push(t);
      keys.push(k);
    }
    check(list.length, 'Enter something to find.', 'terms');
    check(list.length <= MOST_TERMS, `Search for at most ${MOST_TERMS} terms at once.`, 'terms');

    const hay = norm(text);
    const hits: { at: number; k: number }[] = [];
    let work = 0;
    const counts = keys.map((key, k) => {
      const body = wholeWord ? `(?<!${WORD})${escapeRe(key)}(?!${WORD})` : escapeRe(key);
      const source = overlap ? `(?=${body})` : body;
      const spend = (n: number) => {
        work += n;
        check(
          work <= MOST_WORK,
          'This search is too large. Use fewer or shorter terms, or a shorter text.',
          'terms',
        );
      };
      spend(hay.length * (2 + key.length / 20));
      const count = (hay.match(new RegExp(source, 'gu')) ?? []).length;
      spend(count * (key.length + 10));
      const re = new RegExp(source, 'gu');
      for (let i = 0; i < count && i < MOST_ROWS; i++) {
        const at = re.exec(hay)!.index;
        hits.push({ at, k });
        if (overlap) re.lastIndex = splitsPair(hay, at + 1) ? at + 2 : at + 1;
      }
      return { term: list[k], count };
    });
    hits.sort((a, b) => a.at - b.at || a.k - b.k);
    const where = locator(text);
    const locations = hits.slice(0, MOST_ROWS).map(({ at, k }) => {
      const { line, column } = where(at);
      return {
        term: list[k],
        line,
        column,
        offset: at,
        context: around(text, at, at + keys[k].length),
      };
    });
    let total = 0;
    for (const c of counts) total += c.count;
    return {
      total,
      counts,
      notice:
        total > MOST_ROWS
          ? `Showing the first ${MOST_ROWS} of ${total} locations. Counts include all of them.`
          : null,
      locations,
    };
  },
  checks: {
    'Counts add up': (o) => o.counts.reduce((t, c) => t + c.count, 0) === o.total,
    'Locations are in order': (o) =>
      o.locations.length === Math.min(o.total, MOST_ROWS) &&
      o.locations.every((l, i) => !i || l.offset >= o.locations[i - 1].offset),
  },
  probes: [
    { text: 'a'.repeat(20000), terms: 'a\naa\naaa', overlap: true },
    { text: 'ab'.repeat(10000), terms: 'a\nb', wholeWord: true, ignoreCase: true },
    { text: '😀Ж'.repeat(6000), terms: 'ж\n😀', ignoreCase: true },
  ],
  examples: [
    {
      title: 'Words in a support reply',
      inputs: {
        text: 'Thanks for your order. Your order ships Monday.\nThe order number is in your inbox, and reordering is easy.',
        terms: 'order\nyour',
        ignoreCase: true,
        wholeWord: true,
      },
      outputs: {
        total: 6,
        counts: [
          { term: 'order', count: 3 },
          { term: 'your', count: 3 },
        ],
        locations: [
          { term: 'your', line: 1, column: 12, offset: 11 },
          { term: 'order', line: 1, column: 17, offset: 16 },
          { term: 'your', line: 1, column: 24, offset: 23 },
          { term: 'order', line: 1, column: 29, offset: 28 },
          { term: 'order', line: 2, column: 5, offset: 52 },
          { term: 'your', line: 2, column: 24, offset: 71 },
        ],
      },
    },
    {
      title: 'Letter r in strawberry',
      inputs: { text: 'strawberry', terms: 'r' },
      outputs: {
        total: 3,
        locations: [{ column: 3 }, { column: 8 }, { column: 9 }],
      },
    },
    {
      title: 'Overlapping matches in banana',
      inputs: { text: 'banana', terms: 'ana', overlap: true },
      outputs: { total: 2, locations: [{ column: 2 }, { column: 4 }] },
    },
    {
      title: 'Same search without overlaps',
      inputs: { text: 'banana', terms: 'ana' },
      outputs: { total: 1 },
    },
    {
      title: 'A phrase and a space',
      inputs: { text: 'to be or not to be, that is the question', terms: 'to be\n ' },
      outputs: {
        total: 11,
        counts: [
          { term: 'to be', count: 2 },
          { term: ' ', count: 9 },
        ],
      },
    },
  ],
  refusals: [{ inputs: { text: 'hello', terms: '\n' }, message: 'Enter something to find' }],
});
