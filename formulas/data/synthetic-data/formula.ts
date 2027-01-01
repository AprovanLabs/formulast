import { check, defineFormula, f } from 'formulast';
import { writeCsv } from 'formulast/lib/csv';
import { generator, nullMask, parseSpec } from './spec';

const MAX_OUT = 50000;

const customers = [
  'id: id C-####',
  'name: name',
  'email: email',
  'plan: choice free:6 | pro:3 | team:1',
  'joined: date 2027-01-01..2027-12-31',
  'city: city null 20%',
].join('\n');

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export default defineFormula({
  title: 'Synthetic data',
  summary:
    'Generates repeatable rows of made-up test data as CSV or JSON from a short column spec.',
  about:
    'Describe one column per line as "name: type settings". Types are id (id 100 or id ORD-####), uuid, name, first_name, last_name, email, username, city, int 1..100, decimal 0.0..9.5, normal 170 ± 10, date or datetime 2027-01-01..2027-06-30, choice a | b | c (weight options as a:3 | b:1; times and ratios such as 9:30 or 16:9 stay as written, so quote numbers to weight them, as in "9:30":3), bool 70%, words 3..8, and const value. End a line with "null 10%" to blank exactly that share. Names, emails, and usernames in a row belong to one made-up person, and emails always use the reserved domain example.com. The same seed repeats the same rows, and changing one column leaves the others alone. Columns are otherwise independent. Output stops at 50,000 characters.',
  tags: [
    'fake data generator',
    'mock data',
    'test data',
    'dummy data',
    'generate csv',
    'sample json data',
    'random names and emails',
    'how to make test data',
  ],
  sources: [
    {
      title: 'RFC 2606: Reserved Top Level DNS Names',
      url: 'https://www.rfc-editor.org/rfc/rfc2606',
    },
  ],
  caution: 'Seeded values are predictable. Never use them as passwords, keys, or tokens.',
  inputs: {
    columns: f.code({
      label: 'Columns',
      maxLength: 4000,
      help: 'One per line, as "age: int 18..80". Other types: id, uuid, name, email, city, decimal, normal, date, datetime, choice a|b, bool, words, const. Add "null 10%" for gaps.',
    }),
    rows: f.integer({ label: 'Rows', min: 1, max: 1000, default: 20 }),
    format: f.choice({
      label: 'Format',
      options: { csv: 'CSV', json: 'JSON', jsonl: 'JSON Lines' },
      default: 'csv',
    }),
    seed: f.seed(),
  },
  outputs: {
    generated: f.integer({ label: 'Rows generated' }),
    columnCount: f.integer({ label: 'Columns' }),
    nullCount: f.integer({ label: 'Null values' }),
    data: f.code({
      label: 'Generated data',
      syntax: 'csv',
      maxLength: MAX_OUT,
      follows: { format: { json: { syntax: 'json' }, jsonl: { syntax: 'text' } } },
    }),
    schema: f.table({
      label: 'Column summary',
      max: 20,
      columns: {
        column: f.text({ label: 'Column' }),
        type: f.text({ label: 'Type' }),
        rule: f.text({ label: 'Values' }),
        nulls: f.integer({ label: 'Nulls' }),
        distinct: f.integer({ label: 'Distinct' }),
      },
    }),
  },
  compute: ({ columns, rows, format, seed }) => {
    const cols = parseSpec(columns, rows);
    const masks = cols.map((c) => nullMask(c, rows, seed));
    const next = generator(cols, seed);
    const seen = cols.map(() => new Set<unknown>());
    const keys = cols.map((c) => `${JSON.stringify(c.name)}: `);
    const lines: string[] = [];
    if (format === 'csv') lines.push(writeCsv([cols.map((c) => c.name)]));
    let size = lines[0]?.length ?? 0;
    for (let i = 0; i < rows; i++) {
      const row = next(i, (j) => masks[j][i] === 1);
      row.forEach((v, j) => {
        if (v !== null) seen[j].add(v);
      });
      let line: string;
      if (format === 'csv') {
        line = writeCsv([
          row.map((v, j) =>
            typeof v === 'number' && cols[j].places ? v.toFixed(cols[j].places) : v,
          ),
        ]);
        // A lone empty cell would vanish as a blank line.
        if (line === '') line = '""';
      } else line = `{${row.map((v, j) => keys[j] + JSON.stringify(v)).join(', ')}}`;
      size += line.length + (format === 'json' ? 4 : 1);
      check(
        size <= MAX_OUT - 4,
        `That is more than ${MAX_OUT} characters of data. Ask for fewer rows or columns.`,
        'rows',
      );
      lines.push(line);
    }
    const data = format === 'json' ? `[\n  ${lines.join(',\n  ')}\n]` : lines.join('\n');
    const schema = cols.map((c, j) => ({
      column: c.name,
      type: c.kind,
      rule: clip(c.rule, 200),
      nulls: masks[j].reduce((a, b) => a + b, 0),
      distinct: seen[j].size,
    }));
    return {
      generated: rows,
      columnCount: cols.length,
      nullCount: schema.reduce((a, s) => a + s.nulls, 0),
      data,
      schema,
    };
  },
  checks: {
    'Row count matches the output': (o, i) =>
      o.generated === i.rows &&
      (i.format === 'json'
        ? JSON.parse(o.data).length === i.rows
        : o.data.split('\n').length === i.rows + (i.format === 'csv' ? 1 : 0)),
    'Nulls add up': (o, i) =>
      o.schema.reduce((a, s) => a + s.nulls, 0) === o.nullCount &&
      o.schema.every((s) => s.distinct <= i.rows - s.nulls),
    'Identifiers are unique': (o, i) =>
      o.schema.every(
        (s) =>
          !['id', 'uuid', 'email', 'username'].includes(s.type) || s.distinct === i.rows - s.nulls,
      ),
  },
  probes: [
    {
      columns: 'a: id\nb: int 0..9\nc: bool\nd: choice x|y|z null 10%\ne: int 0..99',
      rows: 1000,
    },
    {
      columns: Array.from({ length: 20 }, (_, i) => `c${i}: int 0..9 null 5%`).join('\n'),
      rows: 1000,
    },
    {
      columns: 'u: uuid\nn: name\ne: email\nt: datetime\nw: words 2..4\ng: normal 5 2',
      rows: 350,
    },
    { columns: 'a: id\nb: int 0..9\nc: choice x|y', rows: 1000, format: 'json' },
    {
      columns: Array.from(
        { length: 20 },
        (_, i) =>
          `c${i}: choice (${Array.from({ length: 24 }, (_, j) => (j % 2 ? `"q${j}"` : `${j}:30`)).join('|')})`,
      ).join('\n'),
      rows: 200,
    },
  ],
  examples: [
    {
      title: 'Customer table',
      inputs: { columns: customers, rows: 25 },
      outputs: { generated: 25, columnCount: 6, nullCount: 5 },
    },
    {
      title: 'Orders as JSON',
      inputs: {
        columns:
          'order_id: uuid\nplaced: datetime 2027-03-01..2027-03-31\nitems: int 1..12\ntotal: decimal 5.00..400.00\nstatus: choice paid:8 | pending:1 | refunded:1\nnote: words 3..6 null 50%',
        rows: 10,
        format: 'json',
        seed: 7,
      },
      outputs: { generated: 10, columnCount: 6, nullCount: 5 },
    },
    {
      title: 'Sensor readings',
      inputs: {
        columns:
          'reading: id 1000\nok: bool 95%\ntemp_c: normal 21.5 ± 1.2\nhumidity: int 30..60 null 10%',
        rows: 50,
        format: 'jsonl',
      },
      outputs: { generated: 50, nullCount: 5 },
    },
    {
      title: 'Fixed values',
      inputs: {
        columns: 'n: id 7\nkind: const "a, b"\nlevel: int 3..3\nok: bool 100%\ngap: city null 100%',
        rows: 2,
      },
      outputs: {
        data: 'n,kind,level,ok,gap\n7,"a, b",3,true,\n8,"a, b",3,true,',
        nullCount: 2,
      },
    },
  ],
  refusals: [
    { inputs: { columns: 'pw: password' }, message: 'not generated' },
    { inputs: { columns: 'age: int 80..18' }, message: 'smaller number first' },
    { inputs: { columns: 'e: email gmail.com' }, message: 'example.com' },
  ],
});
