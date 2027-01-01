import { defineFormula, f } from 'formulast';
import * as c from './codecs';

type Codec = (s: string, x: c.Ctx) => string;
const FORMATS = {
  json: 'JSON string',
  javascript: 'JavaScript string',
  csv: 'CSV field',
  html: 'HTML',
  xml: 'XML',
  sql: 'SQL string literal',
  regex: 'Regular expression',
  shell: 'POSIX shell word',
};
type Format = keyof typeof FORMATS;
const CODECS: Record<Format, [Codec, Codec]> = {
  json: [c.escJson, c.unJson],
  javascript: [c.escJs, c.unJs],
  csv: [c.escCsv, c.unCsv],
  html: [c.escHtml, c.unHtml],
  xml: [c.escXml, c.unXml],
  sql: [c.escSql, c.unSql],
  regex: [c.escRegex, c.unRegex],
  shell: [c.escShell, c.unShell],
};
const DELIMS = { comma: ',', semicolon: ';', tab: '\t', pipe: '|' };

const RULES: Record<Format, string> = {
  json: 'RFC 8259 string syntax.',
  javascript:
    'Strict-mode string literal. Without quotes, the output is safe in single quotes, double quotes, and template literals. Unescaping also reads single quotes and template literals without substitutions.',
  csv: 'One RFC 4180 field with doubled quotes.',
  html: 'For text and quoted attributes. Unescaping follows the HTML rules for text content.',
  xml: 'XML 1.0 element content. In attributes, literal tabs and newlines are read as spaces.',
  sql: 'Standard SQL literal with doubled single quotes. Prefer bound parameters in real code.',
  regex:
    'Escaped output matches the text literally, outside character classes, in JavaScript, PCRE, and Python.',
  shell: 'One POSIX shell word. Expansions, globs, and operators are refused when unescaping.',
};

const SHOWN = new Map([
  ['\n', 'line feed'],
  ['\r', 'carriage return'],
  ['\t', 'tab'],
  [' ', 'space'],
  ['', '(nothing)'],
]);
function show(s: string): string {
  const known = SHOWN.get(s);
  if (known) return known;
  if (s.length > 60) return `${s.slice(0, 57)}...`;
  let out = '';
  for (const ch of s) {
    const n = ch.codePointAt(0)!;
    const hidden =
      n < 32 ||
      (n >= 127 && n <= 160) ||
      n === 173 ||
      (n >= 0xd800 && n <= 0xdfff) ||
      (n >= 0x2000 && n <= 0x200f) ||
      (n >= 0x2028 && n <= 0x202f) ||
      (n >= 0x205f && n <= 0x2064) ||
      n === 0x3000 ||
      n === 0xfeff ||
      (n >= 0x300 && n <= 0x36f) ||
      n === 0x20d2;
    out += hidden ? `[U+${n.toString(16).toUpperCase().padStart(4, '0')}]` : ch;
  }
  return out;
}

export default defineFormula({
  title: 'String escaping',
  summary:
    'Escapes or unescapes a string for JSON, JavaScript, CSV, HTML, XML, SQL, regex, or the shell.',
  about:
    "Converts one string to or from its escaped form. JSON, JavaScript, SQL, and CSV output is wrapped in quotes unless you turn that off; when unescaping, surrounding quotes are detected and removed unless you say otherwise. CSV handles a single field. HTML unescaping knows every named and numeric character reference. XML covers the five predefined entities and numeric references, and refuses characters XML 1.0 forbids. SQL follows the standard, where quotes are doubled and backslashes are ordinary, so MySQL-style backslash escapes and E-strings are out of scope. Regex output matches the text literally outside character classes, and only such literal patterns can be unescaped. Shell handles one POSIX word and refuses expansions, globs, operators, and $'...' quoting. JavaScript legacy octal escapes are refused. Input is limited to 8,000 characters.",
  tags: [
    'escape string',
    'unescape',
    'json escape',
    'html entities',
    'regex escape',
    'shell quoting',
    'sql escape quotes',
    'csv',
    'text tools',
    'how to escape quotes',
  ],
  sources: [
    {
      title: 'RFC 8259, The JSON Data Interchange Format',
      url: 'https://www.rfc-editor.org/rfc/rfc8259#section-7',
    },
    {
      title: 'RFC 4180, Common Format for CSV Files',
      url: 'https://www.rfc-editor.org/rfc/rfc4180',
    },
    {
      title: 'WHATWG HTML, Named character references',
      url: 'https://html.spec.whatwg.org/multipage/named-characters.html',
    },
    { title: 'W3C XML 1.0 (Fifth Edition)', url: 'https://www.w3.org/TR/xml/' },
    {
      title: 'ECMA-262, String literals',
      url: 'https://tc39.es/ecma262/#sec-literals-string-literals',
    },
    {
      title: 'POSIX Shell Command Language, Quoting',
      url: 'https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html#tag_19_02',
    },
  ],
  inputs: {
    input: f.code({ label: 'Input', maxLength: 8000 }),
    format: f.choice({ label: 'Format', default: 'json', options: FORMATS }),
    direction: f.choice({
      label: 'Direction',
      default: 'escape',
      options: { escape: 'Escape', unescape: 'Unescape' },
    }),
    delimiter: f.choice({
      label: 'CSV delimiter',
      default: 'comma',
      when: { format: 'csv' },
      options: { comma: 'Comma', semicolon: 'Semicolon', tab: 'Tab', pipe: 'Pipe' },
    }),
    quotes: f.boolean({
      label: 'Surround with quotes',
      default: true,
      advanced: true,
      when: { direction: 'escape', format: ['json', 'javascript', 'csv', 'sql'] },
      help: 'When off, CSV still quotes a field that needs it.',
    }),
    form: f.choice({
      label: 'Surrounding quotes',
      default: 'auto',
      advanced: true,
      when: { direction: 'unescape', format: ['json', 'javascript', 'sql'] },
      help: 'Detection treats text that starts with a quote as a whole literal. Choose absent for bare content, such as SQL content that begins with a doubled quote.',
      options: { auto: 'Detect', quoted: 'Present', bare: 'Absent' },
    }),
    asciiOnly: f.boolean({
      label: 'Escape non-ASCII characters too',
      default: false,
      advanced: true,
      when: { direction: 'escape', format: ['json', 'javascript', 'html', 'xml'] },
    }),
  },
  outputs: {
    escapes: f.integer({
      label: 'Escapes applied',
      follows: { direction: { unescape: { label: 'Escapes decoded' } } },
    }),
    result: f.code({ label: 'Result', maxLength: 50000 }),
    length: f.integer({ label: 'Result length', unit: 'characters' }),
    rule: f.text({ label: 'Convention' }),
    note: f.optional(f.text({ label: 'Note' })),
    changes: f.table({
      label: 'Replacements',
      columns: {
        from: f.text({ label: 'From' }),
        to: f.text({ label: 'To' }),
        count: f.integer({ label: 'Count' }),
      },
    }),
    quoted: f.hidden(f.boolean({ label: 'Wrapped in quotes' })),
  },
  compute: ({ input, format, direction, delimiter, quotes, form, asciiOnly }) => {
    const x: c.Ctx = {
      quotes,
      form,
      ascii: asciiOnly,
      delimiter: DELIMS[delimiter],
      tally: new Map(),
      total: 0,
      wrapped: false,
      notes: [],
    };
    if (format !== 'json' && format !== 'javascript') c.noLone(input, FORMATS[format]);
    const result = CODECS[format][direction === 'escape' ? 0 : 1](input, x);
    const all = [...x.tally.values()].sort((a, b) => b.count - a.count);
    if (all.length > 200)
      x.notes.push(`The table shows 200 of ${all.length} distinct replacements.`);
    if (!result) x.notes.push('The result is an empty string.');
    let length = 0;
    for (const _ of result) length++;
    return {
      escapes: x.total,
      result,
      length,
      rule: RULES[format],
      note: x.notes.length ? x.notes.join(' ') : null,
      changes: all
        .slice(0, 200)
        .map((t) => ({ from: show(t.from), to: show(t.to), count: t.count })),
      quoted: x.wrapped,
    };
  },
  probes: [
    { input: '\u0001'.repeat(2000), format: 'json' },
    { input: '&amp;&#x1F600;&notin;&copy'.repeat(150), format: 'html', direction: 'unescape' },
    { input: "'".repeat(3000), format: 'shell' },
  ],
  examples: [
    {
      title: 'Escape text for JSON',
      inputs: { input: 'She said "use C:\\temp"\nand left.' },
      outputs: { result: '"She said \\"use C:\\\\temp\\"\\nand left."', escapes: 4 },
    },
    {
      title: 'Decode HTML entities',
      inputs: {
        input: 'Caf&eacute; &amp; bar &mdash; 5 &lt; 10 &#8364;',
        format: 'html',
        direction: 'unescape',
      },
      outputs: { result: 'Café & bar — 5 < 10 €', escapes: 5 },
    },
    {
      title: 'Quote a CSV field',
      inputs: { input: 'Smith, John "Jack"', format: 'csv' },
      outputs: { result: '"Smith, John ""Jack"""', escapes: 2 },
    },
    {
      title: 'SQL literal with an apostrophe',
      inputs: { input: "O'Brien", format: 'sql' },
      outputs: { result: "'O''Brien'" },
    },
    {
      title: 'Match a price literally in regex',
      inputs: { input: '$4.99 (approx.)', format: 'regex' },
      outputs: { result: '\\$4\\.99 \\(approx\\.\\)', escapes: 5 },
    },
    {
      title: 'Quote a file name for the shell',
      inputs: { input: "Bob's files/*.txt", format: 'shell' },
      outputs: { result: "'Bob'\\''s files/*.txt'" },
    },
    {
      title: 'Read a JavaScript literal',
      inputs: { input: "'caf\\u00e9\\t\\u{1F600}'", format: 'javascript', direction: 'unescape' },
      outputs: { result: 'café\t😀' },
    },
  ],
  refusals: [
    { inputs: { input: '"bad \\q escape"', direction: 'unescape' }, message: 'not a JSON escape' },
    {
      inputs: { input: '"$HOME/bin"', format: 'shell', direction: 'unescape' },
      message: 'expansion',
    },
  ],
});
