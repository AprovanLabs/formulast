import { check, defineFormula, f } from 'formulast';
import {
  compareDecimal,
  compareText,
  type Decimal,
  leadingNumber,
  naturalKey,
  readSeparator,
  splitLines,
  textKey,
} from './lines';

const MOST = 20000;
const MAX_LINES = 2000;
const MAX_OUT = 40000;
const ROWS = 500;

interface Group {
  first: number;
  count: number;
  shown: boolean;
}

interface Line {
  text: string;
  key: string;
  at: number;
  group: Group;
  order?: string;
  num?: Decimal | null;
}

export default defineFormula({
  title: 'Line tools',
  summary: 'Sorts, deduplicates, filters, numbers, wraps, and joins lines of text in one pass.',
  about:
    'Cleans up a list with one item per line. Steps always run in this order: trim, remove blank lines, filter, deduplicate, sort, reverse, add prefix and suffix, number, join. Deduplication keeps the first occurrence and counts repeats. Alphabetical order compares Unicode code points, so capitals come before lowercase unless case is ignored. Natural order compares runs of digits by value (file2 before file10) and puts digits before other characters. Numeric order reads the decimal number that starts each line, such as -3.5 or 12 apples, and puts lines without one last. Ties keep their input order. Filters match plain text. A single trailing newline ends the last line, and output uses \\n line breaks. Limits: 20,000 characters, 2,000 lines, and 40,000 characters of output.',
  tags: [
    'sort lines',
    'remove duplicate lines',
    'natural sort',
    'alphabetize list',
    'dedupe',
    'add prefix to each line',
    'number lines',
    'text tools',
    'list tools',
    'how to sort a list',
  ],
  inputs: {
    text: f.bulk({ label: 'Lines', maxLength: MOST }),
    sort: f.choice({
      label: 'Sort',
      default: 'none',
      options: {
        none: 'Keep order',
        natural: 'Natural (file2 before file10)',
        alpha: 'Alphabetical',
        numeric: 'Numeric',
        count: 'Most frequent first',
      },
    }),
    descending: f.boolean({
      label: 'Descending',
      default: false,
      when: { sort: ['natural', 'alpha', 'numeric'] },
    }),
    dedupe: f.choice({
      label: 'Duplicates',
      default: 'keep',
      options: {
        keep: 'Keep all lines',
        unique: 'Remove duplicates',
        repeated: 'Only lines that repeat',
        once: 'Only lines that occur once',
      },
    }),
    trim: f.boolean({ label: 'Trim whitespace', default: false }),
    removeBlank: f.boolean({ label: 'Remove blank lines', default: false }),
    ignoreCase: f.boolean({
      label: 'Ignore case',
      default: false,
      help: 'Applies to filtering, deduplication, counting, and sorting.',
    }),
    filter: f.choice({
      label: 'Filter',
      default: 'none',
      advanced: true,
      options: {
        none: 'No filter',
        contains: 'Keep lines containing',
        excludes: 'Drop lines containing',
        starts: 'Keep lines starting with',
        notStarts: 'Drop lines starting with',
      },
    }),
    match: f.text({
      label: 'Filter text',
      default: '',
      maxLength: 200,
      advanced: true,
      when: { filter: ['contains', 'excludes', 'starts', 'notStarts'] },
    }),
    reverse: f.boolean({ label: 'Reverse order', default: false, advanced: true }),
    prefix: f.text({ label: 'Prefix', default: '', maxLength: 100, advanced: true }),
    suffix: f.text({ label: 'Suffix', default: '', maxLength: 100, advanced: true }),
    numbering: f.boolean({
      label: 'Number lines',
      default: false,
      advanced: true,
      help: 'The number goes in front of any prefix.',
    }),
    start: f.integer({
      label: 'First number',
      default: 1,
      min: -1000000,
      max: 1000000,
      grouping: false,
      advanced: true,
      when: { numbering: true },
    }),
    numberAfter: f.text({
      label: 'After each number',
      default: '. ',
      maxLength: 20,
      advanced: true,
      when: { numbering: true },
    }),
    separator: f.text({
      label: 'Join with',
      default: '\\n',
      maxLength: 50,
      advanced: true,
      help: 'Write \\n for a line break, \\t for a tab, and \\\\ for a backslash.',
    }),
  },
  outputs: {
    lineCount: f.integer({ label: 'Lines in result' }),
    inputCount: f.integer({ label: 'Lines read' }),
    removed: f.integer({ label: 'Lines removed' }),
    distinct: f.integer({
      label: 'Distinct lines',
      help: 'Counted after trimming, blank removal, and filtering.',
    }),
    note: f.optional(f.text({ label: 'Note' })),
    result: f.code({ label: 'Result', maxLength: MAX_OUT }),
    counts: f.table({
      label: 'Occurrences',
      max: ROWS,
      columns: {
        line: f.text({ label: 'Line' }),
        count: f.integer({ label: 'Count' }),
        first: f.integer({ label: 'First seen on line' }),
      },
    }),
    items: f.hidden(f.json({ label: 'Result lines', shape: 'array' })),
  },
  compute: (o) => {
    const sep = readSeparator(o.separator);
    check(sep !== null, 'In the separator, write \\n, \\t, or \\\\ for a backslash.', 'separator');
    check(o.filter === 'none' || o.match !== '', 'Enter the text to filter by.', 'match');
    const raw = splitLines(o.text);
    check(
      raw.length <= MAX_LINES,
      `That is ${raw.length} lines. The limit is 2,000 lines at a time.`,
      'text',
    );
    const fold = (s: string) => (o.ignoreCase ? s.toLowerCase() : s);
    const needle = fold(o.match);
    const groups = new Map<string, Line>();
    const firsts: Line[] = [];
    let lines: Line[] = [];
    raw.forEach((r, i) => {
      const text = o.trim ? r.trim() : r;
      if (o.removeBlank && !text.trim()) return;
      const key = fold(text);
      if (o.filter !== 'none') {
        const hit =
          o.filter === 'contains' || o.filter === 'excludes'
            ? key.includes(needle)
            : key.startsWith(needle);
        if (hit !== (o.filter === 'contains' || o.filter === 'starts')) return;
      }
      // The prefix avoids slow Map lookups on small integer strings in the sandbox.
      const id = `k${key}`;
      const seen = groups.get(id);
      if (seen) {
        seen.group.count++;
        lines.push({ text, key, at: i + 1, group: seen.group });
      } else {
        const line = { text, key, at: i + 1, group: { first: i + 1, count: 1, shown: false } };
        groups.set(id, line);
        firsts.push(line);
        lines.push(line);
      }
    });
    if (o.dedupe !== 'keep') {
      lines = firsts;
      if (o.dedupe === 'repeated') lines = lines.filter((l) => l.group.count > 1);
      if (o.dedupe === 'once') lines = lines.filter((l) => l.group.count === 1);
    }
    const dir = o.descending ? -1 : 1;
    const notes: string[] = [];
    if (o.sort === 'alpha' || o.sort === 'natural') {
      const make = o.sort === 'alpha' ? textKey : naturalKey;
      for (const l of lines) l.order = make(l.key);
      lines.sort((a, b) => dir * compareText(a.order!, b.order!) || a.at - b.at);
    } else if (o.sort === 'numeric') {
      let missing = 0;
      for (const l of lines) {
        l.num = leadingNumber(l.text);
        if (!l.num) missing++;
      }
      if (missing)
        notes.push(
          `${missing} ${missing === 1 ? 'line has' : 'lines have'} no leading number and ${o.reverse ? 'came first after reversing' : 'went last'}.`,
        );
      lines.sort((a, b) => {
        if (a.num && b.num) return dir * compareDecimal(a.num, b.num) || a.at - b.at;
        return (a.num ? -1 : b.num ? 1 : 0) || a.at - b.at;
      });
    } else if (o.sort === 'count')
      lines.sort(
        (a, b) => b.group.count - a.group.count || a.group.first - b.group.first || a.at - b.at,
      );
    if (o.reverse) lines.reverse();

    const items: string[] = [];
    let size = 0;
    lines.forEach((l, i) => {
      const head = o.numbering ? `${o.start + i}${o.numberAfter}` : '';
      const s = head + o.prefix + l.text + o.suffix;
      size += s.length + (i ? sep.length : 0);
      check(
        size <= MAX_OUT,
        'The result would pass 40,000 characters. Shorten the prefix, suffix, or input.',
        'text',
      );
      items.push(s);
    });
    const counts: { line: string; count: number; first: number }[] = [];
    if (o.dedupe !== 'keep' || o.sort === 'count') {
      let shown = 0;
      for (const l of lines) {
        const g = l.group;
        if (g.shown) continue;
        g.shown = true;
        if (++shown <= ROWS) counts.push({ line: l.text, count: g.count, first: g.first });
      }
      if (shown > ROWS) notes.push(`The table shows the first ${ROWS} of ${shown} distinct lines.`);
    }
    return {
      lineCount: items.length,
      inputCount: raw.length,
      removed: raw.length - items.length,
      distinct: groups.size,
      note: notes.length ? notes.join(' ') : null,
      result: items.join(sep),
      counts,
      items,
    };
  },
  checks: {
    'Counts add up': (o) =>
      o.lineCount === o.items.length && o.lineCount + o.removed === o.inputCount,
  },
  probes: [
    { text: Array.from({ length: MAX_LINES }, (_, i) => i).join('\n'), sort: 'count' },
    {
      text: Array.from({ length: 300 }, (_, i) => `f${(i * 7919) % 300}x${i % 97}`).join('\n'),
      sort: 'natural',
    },
    {
      text: Array.from({ length: 300 }, (_, i) => `${(i * 7919) % 300}.${i % 10}`).join('\n'),
      sort: 'numeric',
    },
    { text: `${'1a'.repeat(1000)}\n${'1a'.repeat(999)}`, sort: 'natural', dedupe: 'keep' },
    { text: 'x\n'.repeat(1000), prefix: 'p'.repeat(100), dedupe: 'keep' },
  ],
  examples: [
    {
      title: 'Tidy a list of file names',
      inputs: {
        text: 'report10.pdf\n  report2.pdf\nreport1.pdf\n\nreport2.pdf\nreport10.pdf\nnotes.txt',
        sort: 'natural',
        dedupe: 'unique',
        trim: true,
        removeBlank: true,
      },
      outputs: {
        lineCount: 4,
        removed: 3,
        result: 'notes.txt\nreport1.pdf\nreport2.pdf\nreport10.pdf',
        counts: [{ count: 1 }, { count: 1 }, { count: 2, first: 2 }, { count: 2, first: 1 }],
      },
    },
    {
      title: 'Rank scores from highest',
      inputs: {
        text: '9.5 Ana\n12 Ben\n-1 Cy\nabsent Dee\n100 Eve',
        sort: 'numeric',
        descending: true,
        numbering: true,
      },
      outputs: { result: '1. 100 Eve\n2. 12 Ben\n3. 9.5 Ana\n4. -1 Cy\n5. absent Dee' },
    },
    {
      title: 'Build a quoted list for a query',
      inputs: {
        text: 'ORD-104\nTMP-7\nORD-102\nORD-104',
        filter: 'starts',
        match: 'ORD-',
        dedupe: 'unique',
        sort: 'alpha',
        prefix: "'",
        suffix: "'",
        separator: ', ',
      },
      outputs: { result: "'ORD-102', 'ORD-104'" },
    },
    {
      title: 'Most common log levels',
      inputs: {
        text: 'INFO\nwarn\nERROR\ninfo\nWARN\nInfo',
        sort: 'count',
        dedupe: 'unique',
        ignoreCase: true,
      },
      outputs: {
        result: 'INFO\nwarn\nERROR',
        counts: [{ count: 3 }, { count: 2 }, { count: 1 }],
      },
    },
    {
      title: 'Drop comments and reverse',
      inputs: {
        text: '# settings\nhost=db1\nport=5432\n# old\nuser=app',
        filter: 'notStarts',
        match: '#',
        reverse: true,
      },
      outputs: { result: 'user=app\nport=5432\nhost=db1', lineCount: 3 },
    },
  ],
  refusals: [
    { inputs: { text: 'a\nb', filter: 'contains' }, message: 'filter' },
    { inputs: { text: 'a\nb', separator: '\\x' }, message: 'separator' },
  ],
});
