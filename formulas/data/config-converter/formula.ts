import { check, defineFormula, f, plural } from 'formulast';
import { parseJson } from './json';
import { parseToml } from './toml';
import { Ctx, clip, fail, isTable, type Node } from './tree';
import { writeJson, writeToml, writeYaml } from './write';
import { parseYaml } from './yaml';

type Format = 'json' | 'yaml' | 'toml';
const FORMATS = { json: 'JSON', yaml: 'YAML', toml: 'TOML' };
const MAX_IN = 20000;
const MAX_OUT = 50000;

const PATH = `(?:[\\w-]+|"[^"]*"|'[^']*')(?:[ \\t]*\\.[ \\t]*(?:[\\w-]+|"[^"]*"|'[^']*'))*`;
const ASSIGN = new RegExp(`^${PATH}[ \\t]*=`);
const HEADER = new RegExp(`^\\[\\[?[ \\t]*${PATH}[ \\t]*\\]\\]?[ \\t]*(?:#.*)?$`);

function detect(s: string): Format {
  const first = /^(?:[ \t]*(?:#.*)?\n)*[ \t]*(.*)/.exec(s)![1].trim();
  if (!first) fail('The input holds only comments.');
  const body = s.trim();
  if (first.length < 500) {
    if (ASSIGN.test(first)) return 'toml';
    // A lone [1] or ["a"] is JSON; a header with more lines after it is TOML.
    if (HEADER.test(first) && (body !== first || /^\[\s*[A-Za-z_]/.test(first)))
      if (!/^\[\s*(?:true|false|null)\s*\]$/.test(body)) return 'toml';
  }
  if (/^[[{]\s*(?:["{[\d\]}-]|(?:true|false|null)\b)/.test(body)) return 'json';
  if (/^"(?:[^"\\\n]|\\.)*"$/.test(body)) return 'json';
  return 'yaml';
}

const NOTES = new Map<string, (n: number, x: string) => string>([
  ['comments', (n) => `${plural(n, 'comment')} left out.`],
  [
    'dates',
    (n, x) => `${plural(n, 'date or time', 'dates or times')} written as text, such as ${x}.`,
  ],
  ['nulls', (n, x) => `${plural(n, 'null value')} dropped or replaced, such as ${x}.`],
]);

const SAMPLE = `# Service settings
service:
  name: billing-api
  port: 8080
  debug: false
  ratio: 0.75
  regions: [eu-west, us-east]
database:
  host: db.internal
  pool: { min: 2, max: 10 }
  motd: "Ready: accept traffic"
workers:
  - queue: emails
    retries: 3
  - queue: invoices
    retries: 5`;

export default defineFormula({
  title: 'Config converter',
  summary:
    'Converts configuration between JSON, YAML, and TOML, and stops at syntax it cannot carry over safely.',
  about:
    'Reads JSON, TOML 1.0, and the everyday subset of YAML: nested mappings and lists, [ ] and { } collections, quoted text, and | or > text blocks. YAML anchors, aliases, tags, merge keys, multiple documents, and values wrapped over several lines are refused, as are duplicate keys, infinity, NaN, and numbers too precise to carry exactly. Unquoted YAML such as no, on, 012, 1e3, or 1.10 is refused until you quote it or choose a reading. Dates and times stay dates between YAML and TOML and become text in JSON. Comments are dropped. TOML output lists plain values before sub-tables.',
  tags: [
    'yaml to json',
    'json to yaml',
    'toml to json',
    'json to toml',
    'yaml to toml',
    'toml to yaml',
    'configuration',
    'how do i convert yaml to json',
    'convert config file',
  ],
  sources: [
    { title: 'YAML 1.2.2 specification', url: 'https://yaml.org/spec/1.2.2/' },
    { title: 'YAML 1.1 type repository', url: 'https://yaml.org/type/' },
    { title: 'TOML 1.0.0 specification', url: 'https://toml.io/en/v1.0.0' },
    {
      title: 'RFC 8259: The JSON Data Interchange Format',
      url: 'https://www.rfc-editor.org/rfc/rfc8259',
    },
  ],
  inputs: {
    source: f.bulk({ label: 'Configuration', maxLength: MAX_IN }),
    from: f.choice({
      label: 'From',
      options: { auto: 'Detect', ...FORMATS },
      default: 'auto',
    }),
    to: f.choice({ label: 'To', options: FORMATS, default: 'json' }),
    ambiguous: f.choice({
      label: 'Ambiguous YAML values',
      options: {
        refuse: 'Refuse them',
        text: 'Keep as text',
        typed: 'Read as booleans and numbers',
      },
      default: 'refuse',
      when: { from: ['auto', 'yaml'] },
      help: 'Applies to unquoted values like no, on, 1.10, or 1e3. Forms YAML versions read differently, like 012, can only be kept as text.',
    }),
    nulls: f.choice({
      label: 'Null values in TOML',
      options: { refuse: 'Refuse them', omit: 'Drop them', empty: 'Write empty text' },
      default: 'refuse',
      when: { to: 'toml' },
    }),
    indent: f.choice({
      label: 'JSON layout',
      options: { two: '2 spaces', four: '4 spaces', compact: 'One line' },
      default: 'two',
      advanced: true,
      when: { to: 'json' },
    }),
  },
  outputs: {
    conversion: f.text({ label: 'Conversion' }),
    values: f.integer({ label: 'Values converted' }),
    converted: f.code({
      label: 'JSON',
      syntax: 'json',
      maxLength: MAX_OUT,
      follows: {
        to: {
          yaml: { label: 'YAML', syntax: 'yaml' },
          toml: { label: 'TOML', syntax: 'toml' },
        },
      },
    }),
    notes: f.list({ label: 'Notes', of: f.text({ label: 'Note', maxLength: 200 }) }),
    keys: f.hidden(f.list({ label: 'Top-level keys', of: f.text({ label: 'Key' }), max: 200 })),
    depth: f.hidden(f.integer({ label: 'Nesting depth' })),
  },
  compute: ({ source, from, to, ambiguous, nulls, indent }) => {
    let s = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
    s = s.replace(/\r\n/g, '\n');
    check(s.trim(), 'Enter some configuration to convert.', 'source');
    const fmt = from === 'auto' ? detect(s) : from;
    if (fmt !== 'json') {
      // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters
      const m = /[\x00-\x08\x0b-\x1f\x7f]/.exec(s);
      if (m)
        fail(
          `The input holds a control character (code ${m[0].charCodeAt(0)}). Write it as an escape.`,
        );
      if (fmt === 'yaml' && /[\x80-\x84\x86-\x9f\x85\u2028\u2029\ufeff\ufffe\uffff]/.test(s))
        fail(
          'The input holds a raw special character or Unicode line break. Write it as an escape.',
        );
    }
    const ctx = new Ctx();
    const tree =
      fmt === 'json'
        ? parseJson(s, ctx)
        : fmt === 'yaml'
          ? parseYaml(s, ctx, ambiguous)
          : parseToml(s, ctx);
    let values = 0;
    let depth = 0;
    const walk = (n: Node, d: number) => {
      if (Array.isArray(n) || isTable(n)) {
        if (d + 1 > depth) depth = d + 1;
        for (const x of Array.isArray(n) ? n : n.values()) walk(x, d + 1);
      } else if (!(n === null && to === 'toml' && nulls === 'omit')) values++;
    };
    const converted =
      to === 'json'
        ? writeJson(tree, ctx, indent === 'two' ? '  ' : indent === 'four' ? '    ' : '')
        : to === 'yaml'
          ? writeYaml(tree, ctx)
          : writeToml(tree, ctx, nulls);
    check(
      converted.length <= MAX_OUT,
      'The converted text is too long. Convert a smaller part.',
      'source',
    );
    walk(tree, 0);
    const notes = [...ctx.notes].map(([k, v]) => NOTES.get(k)!(v.count, v.first));
    if (from === 'auto') notes.unshift(`Input detected as ${FORMATS[fmt]}.`);
    if (to === 'toml' && !converted) notes.push('The result is an empty TOML document.');
    return {
      values,
      conversion: `${FORMATS[fmt]} to ${FORMATS[to]}`,
      converted,
      notes,
      keys: isTable(tree) ? [...tree.keys()].slice(0, 200).map(clip) : [],
      depth,
    };
  },
  probes: [
    { source: Array.from({ length: 1500 }, (_, i) => `k${i}: ${i}.5`).join('\n'), to: 'toml' },
    { source: Array.from({ length: 1200 }, (_, i) => `k${i} = "v${i}"`).join('\n'), to: 'yaml' },
    { source: `[${'1.25,'.repeat(3500)}0]`, to: 'yaml' },
    { source: `a:\n${'  - b: [1, {c: d}]\n'.repeat(900)}`, to: 'toml' },
    { source: `a = [${'{b = 1},'.repeat(2000)}]`, to: 'yaml' },
    { source: '['.repeat(MAX_IN) },
    { source: `a: ${'1'.repeat(MAX_IN - 10)}_x` },
    { source: `a: ${' '.repeat(MAX_IN - 10)}x` },
    { source: '- '.repeat(5000) },
    { source: `a: |\n${'  text line\n'.repeat(1500)}`, to: 'toml' },
  ],
  examples: [
    {
      title: 'Service config from YAML to JSON',
      inputs: { source: SAMPLE },
      outputs: {
        values: 14,
        conversion: 'YAML to JSON',
        depth: 3,
        notes: ['Input detected as YAML.', '1 comment left out.'],
      },
    },
    {
      title: 'JSON to TOML, dropping nulls',
      inputs: {
        source:
          '{"title": "Demo", "owner": {"name": "Ana", "email": null}, "ports": [8000, 8001], "tags": [{"id": 1}, {"id": 2}]}',
        to: 'toml',
        nulls: 'omit',
      },
      outputs: {
        values: 6,
        converted:
          'title = "Demo"\nports = [8000, 8001]\n\n[owner]\nname = "Ana"\n\n[[tags]]\nid = 1\n\n[[tags]]\nid = 2',
      },
    },
    {
      title: 'TOML to YAML with safe quoting',
      inputs: {
        source:
          'country = "NO"\nversion = "1.10"\nreleased = 2027-05-01\nscale = 2.0\n[limits]\nmax_size = 1_000',
        from: 'toml',
        to: 'yaml',
      },
      outputs: {
        converted:
          'country: "NO"\nversion: "1.10"\nreleased: 2027-05-01\nscale: 2.0\nlimits:\n  max_size: 1000',
      },
    },
    {
      title: 'Keep ambiguous YAML as text',
      inputs: {
        source: 'country: NO\npython: 3.10\nzip: 02134',
        from: 'yaml',
        ambiguous: 'text',
        indent: 'compact',
      },
      outputs: { converted: '{"country":"NO","python":"3.10","zip":"02134"}' },
    },
    {
      title: 'Read ambiguous YAML as typed values',
      inputs: {
        source: 'enabled: yes\nprice: 2.50\nlimit: 1e3',
        ambiguous: 'typed',
        indent: 'compact',
      },
      outputs: { converted: '{"enabled":true,"price":2.5,"limit":1000.0}' },
    },
    {
      title: 'JSON to YAML',
      inputs: {
        source: '{"name": "web", "args": ["--port", "80"], "env": {"DEBUG": "false"}, "empty": {}}',
        from: 'json',
        to: 'yaml',
      },
      outputs: {
        converted: 'name: web\nargs:\n  - "--port"\n  - "80"\nenv:\n  DEBUG: "false"\nempty: {}',
      },
    },
  ],
  refusals: [
    { inputs: { source: 'country: no' }, message: 'ambiguous' },
    { inputs: { source: 'base: &b\n  x: 1' }, message: 'Anchors' },
    { inputs: { source: '{"a": null}', to: 'toml' }, message: 'TOML has no null' },
    { inputs: { source: 'a = 1\na = 2' }, message: 'twice' },
  ],
});
