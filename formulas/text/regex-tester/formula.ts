import { check, defineFormula, f, type Json, refuse } from 'formulast';
import { clip, jsonSize, locator, splitsPair } from '../_shared/w1-text-util';
import { decode, estimate, parse, repeatProduct } from './guard';

const MOST_ROWS = 200;
const MOST_WORK = 1_500_000;
const MOST_OUT = 40000;

const why = (e: unknown) =>
  String((e as Error)?.message ?? e)
    .replace(/^Invalid regular expression: \/[\s\S]*\/[a-z]*: /, '')
    .slice(0, 160);

function compile(src: string, flags: string): RegExp {
  try {
    return new RegExp(src, flags);
  } catch (e) {
    return refuse(`Invalid pattern: ${why(e)}.`, 'pattern');
  }
}

function exec(re: RegExp, s: string): RegExpExecArray | null {
  try {
    return re.exec(s);
  } catch (e) {
    return refuse(`The pattern could not run on this text: ${why(e)}.`, 'pattern');
  }
}

const digit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';

/** Expands a replacement the way String.prototype.replace does. */
function expand(t: string, m: RegExpExecArray, s: string): string {
  if (!t.includes('$')) return t;
  const groups = m.length - 1;
  const end = m.index + m[0].length;
  let out = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c !== '$' || i + 1 === t.length) {
      out += c;
      continue;
    }
    const d = t[i + 1];
    if (d === '$') out += '$';
    else if (d === '&') out += m[0];
    else if (d === '`') out += s.slice(0, m.index);
    else if (d === "'") out += s.slice(end);
    else if (digit(d)) {
      const two = digit(t[i + 2]) ? Number(d + t[i + 2]) : 0;
      const one = Number(d);
      if (two >= 1 && two <= groups) {
        out += m[two] ?? '';
        i++;
      } else if (one >= 1 && one <= groups) out += m[one] ?? '';
      else {
        out += '$';
        continue;
      }
    } else if (d === '<' && m.groups) {
      const close = t.indexOf('>', i + 2);
      if (close < 0) {
        out += '$';
        continue;
      }
      const name = t.slice(i + 2, close);
      out += (Object.hasOwn(m.groups, name) ? m.groups[name] : undefined) ?? '';
      i = close;
      continue;
    } else {
      out += '$';
      continue;
    }
    if (out.length > MOST_OUT) refuse('The replaced text is too long.', 'replacement');
    i++;
  }
  return out;
}

const sample = (label: string) =>
  f.list({ label, of: f.text({ label: 'Sample', maxLength: 200 }), max: 25, default: [] });

export default defineFormula({
  title: 'Regex tester',
  summary: 'Runs a JavaScript regular expression on text and checks it against sample strings.',
  about:
    "Uses JavaScript (ECMAScript) syntax, with flags d, g, i, m, s, u, and y (v is not supported). Write the pattern without surrounding slashes. With the g flag every match is found; without it only the first, as in JavaScript. After an empty match the search moves on by one character. Positions start at 0 and count UTF-16 units, and the end is exclusive. Replacements accept $&, $1, $<name>, $$, $` and $'. Samples pass when the pattern matches anywhere in them, or the whole string if you ask. Each run has a fixed work budget. A trial run estimates the backtracking on your text. Patterns likely to exceed the budget, such as ^(a+)+$ on a long run of a, are refused, and so are repeat counts above 10,000. The check is an estimate, so some slow patterns still stop at the budget. Up to 10,000 characters of text; the first 200 matches are listed.",
  tags: [
    'regex',
    'regular expression',
    'regex tester',
    'text tools',
    'regexp',
    'find and replace',
    'capture groups',
    'does this regex match',
  ],
  sources: [
    {
      title: 'ECMA-262: RegExp (Regular Expression) Objects',
      url: 'https://tc39.es/ecma262/#sec-regexp-regular-expression-objects',
    },
    {
      title: 'ECMA-262: GetSubstitution',
      url: 'https://tc39.es/ecma262/#sec-getsubstitution',
    },
  ],
  inputs: {
    pattern: f.text({
      label: 'Pattern',
      maxLength: 300,
      help: 'JavaScript syntax without the surrounding slashes, such as \\d+.',
    }),
    flags: f.text({
      label: 'Flags',
      maxLength: 8,
      default: 'g',
      help: 'Any of d g i m s u y. Without g only the first match counts.',
    }),
    text: f.bulk({ label: 'Test text', maxLength: 10000, default: '' }),
    replace: f.boolean({ label: 'Replace matches', default: false }),
    replacement: f.text({
      label: 'Replacement',
      maxLength: 500,
      default: '',
      when: { replace: true },
      help: 'Use $1 or $<name> for groups and $& for the whole match. Leave empty to delete matches.',
    }),
    shouldMatch: sample('Should match'),
    shouldNotMatch: sample('Should not match'),
    wholeSample: f.boolean({
      label: 'Samples must match entirely',
      default: false,
      advanced: true,
      help: 'When off, a match anywhere in a sample counts.',
    }),
  },
  outputs: {
    matchCount: f.integer({ label: 'Matches' }),
    verdict: f.optional(f.text({ label: 'Sample tests' })),
    passed: f.optional(f.integer({ label: 'Samples passed' })),
    failed: f.optional(f.integer({ label: 'Samples failed' })),
    notice: f.optional(f.text({ label: 'Note' })),
    replaced: f.code({ label: 'Text after replacement', maxLength: 50000 }),
    matches: f.table({
      label: 'Match list',
      max: MOST_ROWS,
      columns: {
        match: f.text({ label: 'Match' }),
        start: f.integer({ label: 'Start', grouping: false }),
        end: f.integer({ label: 'End', grouping: false }),
        line: f.integer({ label: 'Line' }),
        column: f.integer({ label: 'Column' }),
        groups: f.optional(f.text({ label: 'Groups' })),
      },
    }),
    tests: f.table({
      label: 'Samples',
      columns: {
        sample: f.text({ label: 'Sample' }),
        expected: f.choice({
          label: 'Expected',
          options: { match: 'Match', none: 'No match' },
        }),
        matched: f.boolean({ label: 'Matched' }),
        pass: f.boolean({ label: 'Pass' }),
      },
    }),
    details: f.hidden(
      f.json({
        label: 'Match details',
        shape: 'array',
        help: 'Full matches with each group as { number, name, value, start, end }. Unmatched groups have null values.',
      }),
    ),
    lead: f.text({ label: 'Lead' }),
  },
  headline: 'lead',
  compute: (inp) => {
    const { pattern, text, replace, replacement, shouldMatch, shouldNotMatch, wholeSample } = inp;
    const flags = inp.flags.trim();
    check(pattern !== '', 'Enter a pattern.', 'pattern');
    check(!flags.includes('v'), 'The v flag is not supported here. Use u instead.', 'flags');
    for (let i = 0; i < flags.length; i++) {
      check(
        'dgimsuy'.includes(flags[i]),
        `"${flags[i]}" is not a flag. Use d, g, i, m, s, u, or y.`,
        'flags',
      );
      check(flags.indexOf(flags[i]) === i, `The flag "${flags[i]}" appears twice.`, 'flags');
    }
    compile(pattern, flags);
    const samples = shouldMatch.length + shouldNotMatch.length;
    check(text !== '' || samples > 0, 'Enter test text or some samples.', 'text');

    const global = flags.includes('g');
    const uni = flags.includes('u');
    const plain = flags.replace(/[gd]/g, '');
    const re = compile(pattern, `${plain}${global ? 'g' : ''}`);
    const parsed = parse(pattern, flags);
    check(
      repeatProduct(parsed.root) <= 10000,
      'Repeat counts above 10,000 are not supported.',
      'pattern',
    );
    check(parsed.names.length <= 30, 'Use at most 30 capture groups.', 'pattern');
    // Group positions are read separately, only for the matches listed.
    const exact = parsed.names.length ? compile(pattern, `${plain.replace('y', '')}yd`) : null;
    const names = parsed.names.map((n) => (n === null ? null : decode(n)));

    const guard = (src: typeof parsed, fl: string, s: string[]) => {
      if (!/[*+?{|]/.test(pattern)) return;
      let work = 0;
      try {
        work = estimate(src, fl, s, MOST_WORK);
      } catch {
        work = 0;
      }
      check(
        work <= MOST_WORK,
        'This pattern may backtrack too much on this text and exceed the work limit. Simplify nested or overlapping repeats, anchor the pattern, or shorten the text.',
        'pattern',
      );
    };

    const where = locator(text);
    const matches: {
      match: string;
      start: number;
      end: number;
      line: number;
      column: number;
      groups: string | null;
    }[] = [];
    const details: Json[] = [];
    let room = 60000;
    let matchCount = 0;
    const out: string[] = [];
    let size = 0;
    let copied = 0;
    if (text !== '') {
      guard(parsed, flags, [text]);
      for (let m = exec(re, text); m; m = exec(re, text)) {
        matchCount++;
        const start = m.index;
        const end = start + m[0].length;
        if (replace) {
          const piece = text.slice(copied, start) + expand(replacement, m, text);
          size += piece.length;
          check(size <= MOST_OUT, 'The replaced text is too long.', 'replacement');
          out.push(piece);
          copied = end;
        }
        if (matches.length < MOST_ROWS && room > 0) {
          const groups: Json[] = [];
          const brief: string[] = [];
          room -= jsonSize(m[0]) + 60;
          let spans: RegExpIndicesArray | undefined;
          if (exact) {
            exact.lastIndex = start;
            spans = exec(exact, text)?.indices;
          }
          for (let g = 1; g < m.length; g++) {
            const v = m[g] ?? null;
            const at = spans?.[g];
            const name = names[g - 1] ?? null;
            groups.push({
              number: g,
              name,
              value: v,
              start: at ? at[0] : null,
              end: at ? at[1] : null,
            });
            room -= 150 + (v ? jsonSize(v) : 0);
            brief.push(`${name ?? g}: ${v === null ? '(none)' : clip(v, 60)}`);
          }
          if (room > 0 || !matches.length) {
            const { line, column } = where(start);
            matches.push({
              match: clip(m[0], 200),
              start,
              end,
              line,
              column,
              groups: brief.length ? clip(brief.join(', '), 300) : null,
            });
            details.push({ match: m[0], start, end, groups });
          }
        }
        if (!global) break;
        if (end === start) re.lastIndex = uni && splitsPair(text, end + 1) ? end + 2 : end + 1;
      }
    }
    let replaced = '';
    const notes: string[] = [];
    if (replace && text !== '') {
      replaced = out.join('') + text.slice(copied);
      check(
        replaced.length <= MOST_OUT && jsonSize(replaced) <= 80000,
        'The replaced text is too long.',
        'replacement',
      );
      if (replaced === '') notes.push('The text is empty after replacement.');
    }
    if (matchCount > matches.length)
      notes.push(`Listing the first ${matches.length} of ${matchCount} matches.`);

    const tests: { sample: string; expected: 'match' | 'none'; matched: boolean; pass: boolean }[] =
      [];
    let passed = 0;
    if (samples) {
      const all = shouldMatch.concat(shouldNotMatch);
      const src = wholeSample ? `(?:${pattern})(?![\\s\\S])` : pattern;
      const fl = wholeSample ? `${plain.replace('y', '')}y` : plain;
      const probe = compile(src, fl);
      guard(wholeSample ? parse(src, fl) : parsed, fl, all);
      all.forEach((s, i) => {
        probe.lastIndex = 0;
        const matched = exec(probe, s) !== null;
        const want = i < shouldMatch.length;
        const pass = matched === want;
        if (pass) passed++;
        tests.push({ sample: s, expected: want ? 'match' : 'none', matched, pass });
      });
    }
    const failed = samples - passed;
    return {
      matchCount,
      verdict: samples
        ? failed
          ? `${failed} of ${samples} failed`
          : `All ${samples} passed`
        : null,
      passed: samples ? passed : null,
      failed: samples ? failed : null,
      notice: notes.length ? notes.join(' ') : null,
      replaced,
      matches,
      tests,
      details,
      lead: samples && (text === '' || failed > 0) ? 'verdict' : 'matchCount',
    };
  },
  checks: {
    'Matches are ordered and exact': (o, i) => {
      let at = 0;
      for (const d of o.details as { match: string; start: number; end: number }[]) {
        if (d.start < at || i.text.slice(d.start, d.end) !== d.match) return false;
        at = d.end;
      }
      return o.matches.length === o.details.length && o.matchCount >= o.matches.length;
    },
  },
  probes: [
    { pattern: '(a+)+$', text: `${'a'.repeat(40)}!` },
    { pattern: '\\d*', text: 'ab1'.repeat(3000), replace: true, replacement: '<$&>' },
    { pattern: '(a)(b)?', text: 'ab'.repeat(5000) },
    { pattern: '[\\w.+-]+@[\\w-]+\\.[\\w.]+', text: 'a'.repeat(10000) },
    {
      pattern: '(\\d+\\.\\d+\\.\\d+\\.\\d+) .*?\\[(.*?)\\] "(.*?)" (\\d+) (\\d+)',
      text: '127.0.0.1 - frank [10/Oct/2000:13:55:36 -0700] "GET /a.gif HTTP/1.0" 200 2326\n'.repeat(
        75,
      ),
    },
    {
      pattern: '(?:\\w+ )*(?:\\d+|[A-Z])',
      text: 'lorem ipsum dolor sit amet. '.repeat(300),
      shouldNotMatch: Array(25).fill('lorem ipsum '.repeat(16)),
    },
  ],
  examples: [
    {
      title: 'Dates with named groups',
      inputs: {
        pattern: '(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})',
        text: 'Order A-1042 shipped 2026-03-14. Order B-2210 shipped 2026-04-02.',
      },
      outputs: {
        matchCount: 2,
        matches: [
          { match: '2026-03-14', start: 21, end: 31, groups: 'year: 2026, month: 03, day: 14' },
          { match: '2026-04-02', start: 54, end: 64 },
        ],
      },
    },
    {
      title: 'Swap first and last names',
      inputs: {
        pattern: '(\\w+), (\\w+)',
        text: 'Lovelace, Ada\nTuring, Alan',
        replace: true,
        replacement: '$2 $1',
      },
      outputs: { matchCount: 2, replaced: 'Ada Lovelace\nAlan Turing' },
    },
    {
      title: 'Check a postal code pattern',
      inputs: {
        pattern: '\\d{5}(-\\d{4})?',
        shouldMatch: ['94107', '94107-1234'],
        shouldNotMatch: ['9410', 'ABCDE', '941071'],
        wholeSample: true,
      },
      outputs: { verdict: 'All 5 passed', passed: 5, failed: 0 },
    },
    {
      title: 'A sample that slips through',
      inputs: {
        pattern: '\\d{5}',
        shouldMatch: ['94107'],
        shouldNotMatch: ['941071'],
      },
      outputs: { verdict: '1 of 2 failed', failed: 1 },
    },
    {
      title: 'Whole word, ignoring case',
      inputs: {
        pattern: '\\bcat\\b',
        flags: 'gi',
        text: 'Cat catalog concat cat',
      },
      outputs: { matchCount: 2, matches: [{ start: 0 }, { start: 19 }] },
    },
    {
      title: 'Empty matches',
      inputs: { pattern: '\\d*', text: 'a1b22' },
      outputs: {
        matchCount: 5,
        matches: [
          { match: '', start: 0 },
          { match: '1', start: 1 },
          { match: '', start: 2 },
          { match: '22', start: 3 },
          { match: '', start: 5 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { pattern: '(abc', text: 'abc' }, message: 'Invalid pattern' },
    {
      inputs: { pattern: '^(a+)+$', text: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!' },
      message: 'backtrack',
    },
  ],
});
