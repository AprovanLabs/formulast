import { defineFormula, f, refuse, type Scalar } from 'formulast';
import { clip, Dict } from '../_shared/w1-json-core';
import {
  type Cell,
  detect,
  type Format,
  fromGrid,
  no,
  readDelimited,
  readJson,
  readMd,
  readSql,
  type Table,
} from './read';
import { infer, writeDelimited, writeJson, writeMd, writeSql } from './write';

const NAMES: Record<Format, string> = {
  csv: 'CSV',
  tsv: 'TSV',
  json: 'JSON',
  md: 'Markdown',
  sql: 'SQL INSERT',
};

const SAMPLE =
  'sku,name,price,in_stock\n00412,"Desk lamp, brass",49.90,true\n01077,Oak shelf,120,false\n00093,"Mug ""XL""",8.5,true';

function preview(c: Cell): Scalar | null {
  if (c !== null && typeof c === 'object') {
    const x = Number(c.n);
    return Number.isFinite(x) && Math.abs(x) <= Number.MAX_SAFE_INTEGER ? x : clip(c.n, 500);
  }
  return typeof c === 'string' ? clip(c, 500) : c;
}

export default defineFormula({
  title: 'Table converter',
  summary: 'Converts a table between CSV, TSV, JSON, Markdown, and SQL INSERT statements.',
  about:
    'Reads CSV and TSV with quoted cells, JSON arrays of objects, one Markdown table, or INSERT statements with a column list and literal values. Text from CSV, TSV, and Markdown stays text unless type inference is on; then plain numbers that keep their exact value, true, false, and empty cells (as null) are converted, while 007 stays text. JSON and SQL keep their own types and digits; nested JSON becomes text. Missing values become null, or empty cells in CSV, TSV, and Markdown. Blank or repeated column names are renamed. Markdown output escapes inline markup and writes line breaks as <br>; on input other markup is kept as written. SQL output quotes every identifier. Use the MySQL dialect for backslash escapes. Limits: 20,000 characters, 2,000 rows, 100 columns, 10,000 cells.',
  tags: [
    'csv',
    'json',
    'csv to json',
    'json to csv',
    'csv to markdown',
    'csv to sql',
    'tsv',
    'table converter',
    'convert table',
  ],
  sources: [
    {
      title: 'RFC 4180: Common Format for CSV Files',
      url: 'https://www.rfc-editor.org/rfc/rfc4180',
    },
    {
      title: 'GitHub Flavored Markdown: Tables',
      url: 'https://github.github.com/gfm/#tables-extension-',
    },
    {
      title: 'MySQL 8.4: String literals',
      url: 'https://dev.mysql.com/doc/refman/8.4/en/string-literals.html',
    },
  ],
  inputs: {
    source: f.bulk({ label: 'Table', maxLength: 20000 }),
    to: f.choice({
      label: 'Convert to',
      default: 'json',
      options: { json: 'JSON', csv: 'CSV', tsv: 'TSV', md: 'Markdown', sql: 'SQL INSERT' },
    }),
    from: f.choice({
      label: 'Convert from',
      default: 'auto',
      options: {
        auto: 'Detect automatically',
        csv: 'CSV',
        tsv: 'TSV',
        json: 'JSON',
        md: 'Markdown',
        sql: 'SQL INSERT',
      },
    }),
    inferTypes: f.boolean({
      label: 'Infer types',
      default: false,
      help: 'Turns text such as 42 and true into numbers and booleans, and empty text into null.',
    }),
    tableName: f.text({
      label: 'Table name',
      default: 'my_table',
      maxLength: 100,
      when: { to: 'sql' },
    }),
    dialect: f.choice({
      label: 'SQL dialect',
      default: 'standard',
      when: { to: 'sql' },
      options: { standard: 'Standard (PostgreSQL)', mysql: 'MySQL', sqlite: 'SQLite' },
    }),
    perRow: f.boolean({
      label: 'One INSERT per row',
      default: false,
      advanced: true,
      when: { to: 'sql' },
    }),
    header: f.boolean({
      label: 'First row holds column names',
      default: true,
      advanced: true,
      when: { from: ['auto', 'csv', 'tsv'] },
    }),
    backslashes: f.boolean({
      label: 'Read MySQL backslash escapes',
      default: false,
      advanced: true,
      when: { from: ['auto', 'sql'] },
      help: 'Applies to SQL input only.',
    }),
    align: f.boolean({
      label: 'Align Markdown columns',
      default: true,
      advanced: true,
      when: { to: 'md' },
    }),
  },
  outputs: {
    rowCount: f.integer({ label: 'Rows' }),
    columnCount: f.integer({ label: 'Columns' }),
    readAs: f.text({ label: 'Read as' }),
    note: f.optional(f.text({ label: 'Note' })),
    output: f.code({
      label: 'JSON output',
      syntax: 'json',
      maxLength: 50000,
      follows: {
        to: {
          csv: { label: 'CSV output', syntax: 'csv' },
          tsv: { label: 'TSV output', syntax: 'tsv' },
          md: { label: 'Markdown output', syntax: 'md' },
          sql: { label: 'SQL output', syntax: 'sql' },
        },
      },
    }),
    table: f.grid({ label: 'Table preview', max: 200, maxColumns: 60 }),
  },
  compute: ({
    source,
    to,
    from,
    inferTypes,
    tableName,
    dialect,
    perRow,
    header,
    backslashes,
    align,
  }) => {
    const src = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
    if (!src.trim()) no('Enter a table to convert.');
    const fmt = from === 'auto' ? detect(src) : from;
    let t: Table;
    if (fmt === 'json') t = readJson(src);
    else if (fmt === 'md') t = readMd(src);
    else if (fmt === 'sql') t = readSql(src, backslashes);
    else t = fromGrid(readDelimited(src, fmt === 'csv' ? ',' : '\t'), header);

    const notes = t.notes;
    const taken = new Dict<true>();
    const given = new Dict<true>();
    for (const c of t.columns) given.set(c, true);
    let renamed = 0;
    t.columns = t.columns.map((c, i) => {
      let name = c;
      if (!c.trim() || taken.has(c)) {
        const base = c.trim() ? c : `column${i + 1}`;
        name = base;
        for (let k = 2; taken.has(name) || given.has(name); k++) name = `${base}_${k}`;
        renamed++;
      }
      taken.set(name, true);
      return name;
    });
    if (renamed)
      notes.push(
        `${renamed} blank or repeated column name${renamed > 1 ? 's were' : ' was'} replaced.`,
      );
    if (inferTypes) t.rows = t.rows.map((r) => r.map(infer));

    if (to === 'sql' && !t.rows.length) refuse('There are no data rows to insert.', 'source');
    const output =
      to === 'json'
        ? writeJson(t)
        : to === 'md'
          ? writeMd(t, align)
          : to === 'sql'
            ? writeSql(t, tableName, dialect, perRow)
            : writeDelimited(t, to === 'csv' ? ',' : '\t');
    if (output.length > 80000)
      refuse('The converted table is too large. Convert a smaller part.', 'source');

    const w = Math.min(t.columns.length, 60);
    const h = Math.min(t.rows.length, 200, Math.floor(4000 / w));
    if (w < t.columns.length || h < t.rows.length)
      notes.push(`The preview shows ${h} rows and ${w} columns; the output has everything.`);
    return {
      rowCount: t.rows.length,
      columnCount: t.columns.length,
      readAs: NAMES[fmt],
      note: notes.length ? notes.join(' ') : null,
      output,
      table: {
        columns: t.columns.slice(0, w).map((c) => clip(c, 80)),
        rows: t.rows.slice(0, h).map((r) => r.slice(0, w).map(preview)),
      },
    };
  },
  checks: {
    'JSON output parses': (o, i) => i.to !== 'json' || JSON.parse(o.output).length === o.rowCount,
  },
  probes: [
    { source: `a,b,c,d\n${'1,x,2.5,true\n'.repeat(1500)}`, inferTypes: true },
    { source: `a,b\n${'"q""x",*y*\n'.repeat(1800)}`, to: 'md' },
    { source: `a,b\n${"it's,2\n".repeat(1200)}`, to: 'sql', perRow: true },
    { source: `INSERT INTO t (a, b) VALUES ${"(1, 'x'),".repeat(1990)}(2, 'y');`, to: 'csv' },
    {
      source: JSON.stringify(Array.from({ length: 700 }, (_, i) => ({ id: i, v: 'abc' }))),
      to: 'md',
    },
    { source: `| a | b |\n|---|---|\n${'| 1 | x\\|y |\n'.repeat(1400)}` },
  ],
  examples: [
    {
      title: 'CSV to JSON, keeping text',
      inputs: { source: SAMPLE },
      outputs: {
        rowCount: 3,
        columnCount: 4,
        readAs: 'CSV',
        output: JSON.stringify(
          [
            { sku: '00412', name: 'Desk lamp, brass', price: '49.90', in_stock: 'true' },
            { sku: '01077', name: 'Oak shelf', price: '120', in_stock: 'false' },
            { sku: '00093', name: 'Mug "XL"', price: '8.5', in_stock: 'true' },
          ],
          null,
          2,
        ),
      },
    },
    {
      title: 'JSON to CSV',
      inputs: {
        source:
          '[{"id": 1, "note": "He said \\"hi\\""}, {"id": 2, "note": null, "tags": ["a", "b"]}]',
        to: 'csv',
      },
      outputs: { readAs: 'JSON', output: 'id,note,tags\n1,"He said ""hi""",\n2,,"[""a"",""b""]"' },
    },
    {
      title: 'TSV to Markdown',
      inputs: { source: 'Operator\tMeaning\n|\tBitwise or\n*\tMultiply', to: 'md', align: false },
      outputs: {
        readAs: 'TSV',
        output: '| Operator | Meaning |\n| --- | --- |\n| \\| | Bitwise or |\n| \\* | Multiply |',
      },
    },
    {
      title: 'CSV to SQL with inferred types',
      inputs: {
        source: "id,author,born\n1,Flannery O'Connor,1925\n2,Anonymous,",
        to: 'sql',
        tableName: 'authors',
        inferTypes: true,
      },
      outputs: {
        output:
          'INSERT INTO "authors" ("id", "author", "born") VALUES\n(1, \'Flannery O\'\'Connor\', 1925),\n(2, \'Anonymous\', NULL);',
      },
    },
    {
      title: 'SQL INSERT to TSV',
      inputs: {
        source: "INSERT INTO cities (name, pop) VALUES ('Oslo', 709000), ('Bergen', 291940);",
        from: 'sql',
        to: 'tsv',
      },
      outputs: { readAs: 'SQL INSERT', output: 'name\tpop\nOslo\t709000\nBergen\t291940' },
    },
    {
      title: 'Markdown to MySQL',
      inputs: {
        source: '| path | ok |\n|:-----|---:|\n| C:\\\\temp | true |\n| a\\|b | false |',
        from: 'md',
        to: 'sql',
        tableName: 'paths',
        dialect: 'mysql',
        perRow: true,
        inferTypes: true,
      },
      outputs: {
        output:
          "INSERT INTO `paths` (`path`, `ok`) VALUES ('C:\\\\temp', TRUE);\nINSERT INTO `paths` (`path`, `ok`) VALUES ('a|b', FALSE);",
      },
    },
  ],
  refusals: [
    { inputs: { source: 'a,b\n1,2,3' }, message: 'has 3 cells' },
    { inputs: { source: 'INSERT INTO t (a) VALUES (NOW());' }, message: 'literal values' },
  ],
});
