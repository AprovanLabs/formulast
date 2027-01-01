import { check, defineFormula, f, refuse } from 'formulast';
import { utf8 } from 'formulast/lib/bytes';
import { writeCsv } from 'formulast/lib/csv';
import { clip, loadTable, notesOutput, notesText, RFC4180, tableInput } from './load';

const LIMIT = 50000;
const HTML = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;'],
]);

function urlEncode(s: string): string {
  if (/^[A-Za-z0-9\-_.~]*$/.test(s)) return s;
  let out = '';
  for (const b of utf8(s)) {
    const ch = String.fromCharCode(b);
    out += /[A-Za-z0-9\-_.~]/.test(ch) ? ch : `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

const ESCAPES: Record<string, (s: string) => string> = {
  none: (s) => s,
  html: (s) => s.replace(/[&<>"']/g, (c) => HTML.get(c)!),
  json: (s) => JSON.stringify(s).slice(1, -1),
  csv: (s) => writeCsv([[s]]),
  url: urlEncode,
};

const SEPS: Record<string, string> = {
  line: '\n',
  blank: '\n\n',
  comma: ', ',
  commaLine: ',\n',
  none: '',
};

type Part = string | { col: number };

function find(columns: string[], name: string) {
  const i = columns.indexOf(name);
  if (i >= 0) return i;
  const low = name.toLowerCase();
  return columns.findIndex((c) => c.toLowerCase() === low);
}

const people =
  'name,event,seat\nAna Silva,Spring Gala,B12\nBen Olsen,Spring Gala,C4\nChen Wu,Autumn Fair,A7';

export default defineFormula({
  title: 'Template fill',
  summary: 'Fills a text template once for every row of a CSV or JSON table, like a mail merge.',
  about:
    "Replaces each {{column}} placeholder with that row's value, exactly as written in the data. Names ignore case and spaces inside the braces. Placeholders that match no column are listed and, by default, left as written. Only plain substitution is supported: no conditions, loops, filters, or nested paths. Escaping applies to inserted values only. HTML escaping suits element text and quoted attributes. JSON escaping produces the inside of a string, so keep the quotes in the template. CSV escaping wraps the whole value in quotes when needed. URL escaping percent-encodes everything but letters, digits, and - _ . ~. Reads CSV, TSV, or a JSON array of objects up to 1000 rows and 40 columns, and produces up to 50,000 characters.",
  tags: [
    'csv',
    'mail merge',
    'template',
    'text tools',
    'bulk text generator',
    'fill placeholders',
    'how to mail merge from csv',
    'mustache',
  ],
  sources: [
    RFC4180,
    {
      title: 'RFC 8259: The JavaScript Object Notation (JSON) Data Interchange Format',
      url: 'https://www.rfc-editor.org/rfc/rfc8259#section-7',
    },
    {
      title: 'RFC 3986: Uniform Resource Identifier (URI): Generic Syntax',
      url: 'https://www.rfc-editor.org/rfc/rfc3986#section-2',
    },
  ],
  inputs: {
    table: tableInput(),
    template: f.code({
      label: 'Template',
      maxLength: 5000,
      help: 'Mark each value with its column name in double braces, such as {{name}}.',
    }),
    escaping: f.choice({
      label: 'Escape values for',
      default: 'none',
      options: { none: 'No escaping', html: 'HTML', json: 'JSON string', csv: 'CSV', url: 'URL' },
    }),
    separator: f.choice({
      label: 'Between rows',
      default: 'line',
      options: {
        line: 'New line',
        blank: 'Blank line',
        comma: 'Comma and space',
        commaLine: 'Comma and new line',
        none: 'Nothing',
        custom: 'Custom',
      },
    }),
    customSeparator: f.text({
      label: 'Custom separator',
      default: ' | ',
      maxLength: 100,
      when: { separator: 'custom' },
      help: 'Write \\n for a new line and \\t for a tab.',
    }),
    unknown: f.choice({
      label: 'Unknown placeholders',
      default: 'keep',
      advanced: true,
      options: { keep: 'Leave as written', blank: 'Leave blank', refuse: 'Stop with an error' },
    }),
    fallback: f.text({
      label: 'Text for empty cells',
      default: '',
      maxLength: 200,
      advanced: true,
    }),
  },
  outputs: {
    filled: f.integer({ label: 'Rows filled' }),
    emptyCells: f.integer({ label: 'Empty values inserted' }),
    notes: notesOutput(),
    unknownPlaceholders: f.list({
      label: 'Unknown placeholders',
      of: f.text({ label: 'Placeholder' }),
    }),
    output: f.code({ label: 'Filled text', maxLength: LIMIT }),
    used: f.list({ label: 'Columns used', of: f.text({ label: 'Column' }) }),
    perRow: f.hidden(
      f.list({ label: 'Text for each row', of: f.text({ label: 'Text' }), max: 1000 }),
    ),
  },
  compute: ({ table, template, escaping, separator, customSeparator, unknown, fallback }) => {
    const t = loadTable(table, 'table', '', true);
    check(t.rows.length, 'The table has no rows to fill.', 'table');
    const parts: Part[] = [];
    const missing: string[] = [];
    const used: string[] = [];
    let count = 0;
    let i = 0;
    let lit = '';
    for (;;) {
      const a = template.indexOf('{{', i);
      if (a < 0) break;
      const b = template.indexOf('}}', a + 2);
      if (b < 0)
        refuse(
          `The placeholder at "${clip(template.slice(a), 20)}" has no closing }}.`,
          'template',
        );
      const inner = template.slice(a + 2, b);
      check(
        !inner.includes('{') && !inner.includes('\n'),
        `Check the braces near "${clip(template.slice(a, b + 2), 30)}". Write placeholders as {{column}}.`,
        'template',
      );
      const name = inner.trim();
      check(name, 'A placeholder is empty. Put a column name inside the braces.', 'template');
      lit += template.slice(i, a);
      i = b + 2;
      count++;
      const col = find(t.columns, name);
      if (col < 0) {
        check(
          !/^[#/^>!&]/.test(name) && !name.includes('|'),
          `{{${clip(name)}}} is not supported. Only plain {{column}} placeholders work here.`,
          'template',
        );
        if (!missing.includes(name)) missing.push(name);
        if (unknown === 'keep') lit += template.slice(a, b + 2);
        continue;
      }
      if (!used.includes(t.columns[col])) used.push(t.columns[col]);
      if (lit) parts.push(lit);
      lit = '';
      parts.push({ col });
    }
    lit += template.slice(i);
    if (lit) parts.push(lit);
    check(
      count,
      `Add at least one placeholder to the template, such as {{${clip(t.columns[0])}}}.`,
      'template',
    );
    check(
      missing.length <= 100,
      'The template has more than 100 unknown placeholders.',
      'template',
    );
    if (missing.length && unknown === 'refuse')
      refuse(
        `No column for {{${clip(missing[0])}}}. Columns are: ${t.columns.slice(0, 12).join(', ')}.`,
        'template',
      );

    const sep =
      separator === 'custom'
        ? customSeparator.replace(/\\([nt\\])/g, (_, c) =>
            c === 'n' ? '\n' : c === 't' ? '\t' : '\\',
          )
        : SEPS[separator];
    const esc = ESCAPES[escaping];
    const spare = esc(fallback);
    const perRow: string[] = [];
    let total = 0;
    let emptyCells = 0;
    for (const r of t.rows) {
      let s = '';
      for (const p of parts) {
        if (typeof p === 'string') s += p;
        else {
          const c = r[p.col];
          if (c === null) {
            emptyCells++;
            s += spare;
          } else s += esc(c as string);
        }
        if (total + s.length > LIMIT)
          refuse(
            `The filled text would pass ${LIMIT} characters. Use fewer rows or a shorter template.`,
          );
      }
      total += s.length + (perRow.length ? sep.length : 0);
      if (total > LIMIT)
        refuse(
          `The filled text would pass ${LIMIT} characters. Use fewer rows or a shorter template.`,
        );
      perRow.push(s);
    }
    return {
      filled: perRow.length,
      emptyCells,
      notes: notesText(t.notes),
      unknownPlaceholders: missing.map((m) => clip(m, 80)),
      output: perRow.join(sep),
      used,
      perRow,
    };
  },
  checks: { 'One text per row': (o) => o.perRow.length === o.filled },
  probes: [
    {
      table: `name\n${Array.from({ length: 1000 }, (_, i) => `é & <${i}>`).join('\n')}`,
      template: '<a href="?q={{name}}">{{name}}</a>',
      escaping: 'url',
    },
    {
      table: `name\n${Array.from({ length: 1000 }, (_, i) => `"é ""& <${i}>"`).join('\n')}`,
      template: '{{name}} {{name}}',
      escaping: 'html',
    },
  ],
  examples: [
    {
      title: 'Event invitations',
      inputs: {
        table: people,
        template: 'Hi {{name}},\nYour seat for the {{event}} is {{seat}}.',
        separator: 'blank',
      },
      outputs: {
        filled: 3,
        output:
          'Hi Ana Silva,\nYour seat for the Spring Gala is B12.\n\nHi Ben Olsen,\nYour seat for the Spring Gala is C4.\n\nHi Chen Wu,\nYour seat for the Autumn Fair is A7.',
      },
    },
    {
      title: 'HTML list items',
      inputs: {
        table: 'shop,rating\nSalt & Pepper,4.50\n<The Nook>,4.0',
        template: '<li>{{shop}} ({{rating}})</li>',
        escaping: 'html',
      },
      outputs: { output: '<li>Salt &amp; Pepper (4.50)</li>\n<li>&lt;The Nook&gt; (4.0)</li>' },
    },
    {
      title: 'JSON records from CSV',
      inputs: {
        table: 'id,quote\n1,"She said ""hi"""\n2,C:\\temp',
        template: '{"id": {{id}}, "quote": "{{quote}}"}',
        escaping: 'json',
        separator: 'commaLine',
      },
      outputs: {
        output: '{"id": 1, "quote": "She said \\"hi\\""},\n{"id": 2, "quote": "C:\\\\temp"}',
      },
    },
    {
      title: 'Search links',
      inputs: {
        table: '[{"city":"São Paulo"},{"city":"Aix-en-Provence"}]',
        template: 'https://example.com/find?q={{city}}',
        escaping: 'url',
        separator: 'custom',
        customSeparator: ' ; ',
      },
      outputs: {
        output:
          'https://example.com/find?q=S%C3%A3o%20Paulo ; https://example.com/find?q=Aix-en-Provence',
      },
    },
    {
      title: 'A misspelled placeholder',
      inputs: {
        table: 'first,last\n"Lee, Jr.",Kim\nSam,',
        template: '{{last}},{{frist}},{{first}}',
        escaping: 'csv',
        fallback: 'n/a',
      },
      outputs: {
        unknownPlaceholders: ['frist'],
        emptyCells: 1,
        output: 'Kim,{{frist}},"Lee, Jr."\nn/a,{{frist}},Sam',
      },
    },
  ],
  refusals: [
    {
      inputs: { table: people, template: 'Hello {{nmae}}', unknown: 'refuse' },
      message: 'No column',
    },
    { inputs: { table: people, template: '{{#vip}}Hi{{/vip}}' }, message: 'not supported' },
  ],
});
