import { defineFormula, f, plural } from 'formulast';
import { extract, type Hit, type Kind } from './extract';

const KINDS: Record<Kind, string> = {
  email: 'Email',
  url: 'URL',
  ipv4: 'IPv4 address',
  date: 'Date',
  currency: 'Currency amount',
  hashtag: 'Hashtag',
  mention: 'Mention',
  number: 'Number',
};
const ROWS = 500;

interface Group {
  hit: Hit;
  count: number;
  line: number;
}

export default defineFormula({
  title: 'Text extractor',
  summary:
    'Pulls emails, URLs, IP addresses, dates, amounts, numbers, hashtags, and mentions out of text.',
  about:
    "Finds common items in up to 10,000 characters and 1,500 items. Each stretch counts once, so digits inside a URL or date are never also numbers. URLs start with http://, https://, ftp://, or www. Emails use ASCII letters, digits, and . _ % + ' -. IPv4 addresses have four parts without leading zeros, and may carry a port or CIDR prefix. Dates need a four-digit year: 2026-03-15, 2026/03/15, 15/03/2026, 15.03.2026, March 15, 2026, or 15 March 2026. Amounts carry a symbol or a common ISO code, read 1,234.56 or 1.234,56, and accept scale words such as million in any case, and k, m, b, or t attached to the digits. Numbers are standalone, with optional sign, comma grouping, and decimal point; 12kg, 10:30, 1.2.3, 3/4, and 555-123-4567 are skipped. Hashtags and mentions need a letter. Duplicates are matched on the normalized value. The table lists the first 500 rows.",
  tags: [
    'extract emails from text',
    'extract urls',
    'extract numbers',
    'find ip addresses',
    'hashtag extractor',
    'extract dates',
    'text tools',
    'list tools',
    'data extraction',
    'how to pull emails from text',
  ],
  sources: [
    {
      title: 'RFC 5321, Simple Mail Transfer Protocol (address length limits)',
      url: 'https://www.rfc-editor.org/rfc/rfc5321#section-4.5.3.1',
    },
    {
      title: 'RFC 3986, Uniform Resource Identifier (URI): Generic Syntax',
      url: 'https://www.rfc-editor.org/rfc/rfc3986',
    },
  ],
  inputs: {
    text: f.bulk({ label: 'Text', maxLength: 10000 }),
    find: f.choice({
      label: 'Extract',
      default: 'all',
      options: {
        all: 'Everything',
        email: 'Email addresses',
        url: 'URLs',
        ipv4: 'IPv4 addresses',
        date: 'Dates',
        currency: 'Currency amounts',
        number: 'Numbers',
        hashtag: 'Hashtags',
        mention: 'Mentions',
      },
    }),
    dedupe: f.boolean({ label: 'Merge duplicates', default: true }),
    order: f.choice({
      label: 'Order',
      default: 'found',
      advanced: true,
      options: { found: 'As found', frequent: 'Most frequent first', alpha: 'Alphabetical' },
    }),
    dateOrder: f.choice({
      label: 'Numeric dates like 03/04/2026',
      default: 'auto',
      advanced: true,
      help: 'Automatic reading uses whichever order is valid and flags dates where both are.',
      options: { auto: 'Automatic', mdy: 'Month first', dmy: 'Day first' },
    }),
    normalized: f.boolean({
      label: 'List normalized values',
      default: false,
      advanced: true,
      help: 'Writes ISO dates, plain numbers, lowercase domains and tags in the copyable list.',
    }),
  },
  outputs: {
    found: f.integer({ label: 'Matches' }),
    unique: f.integer({ label: 'Unique values' }),
    note: f.optional(f.text({ label: 'Note' })),
    list: f.code({ label: 'Extracted values', maxLength: 50000 }),
    summary: f.table({
      label: 'By type',
      columns: {
        type: f.text({ label: 'Type' }),
        matches: f.integer({ label: 'Matches' }),
        distinct: f.integer({ label: 'Unique' }),
      },
    }),
    items: f.table({
      label: 'Items',
      max: ROWS,
      columns: {
        type: f.text({ label: 'Type' }),
        value: f.text({ label: 'Value' }),
        normal: f.text({ label: 'Normalized' }),
        count: f.integer({ label: 'Count' }),
        line: f.integer({ label: 'Line' }),
      },
    }),
    positions: f.hidden(f.json({ label: 'Positions', shape: 'array' })),
  },
  compute: ({ text, find, dedupe, order, dateOrder, normalized }) => {
    const hits = extract(text, dateOrder, 1500).filter((h) => find === 'all' || h.kind === find);
    const groups = new Map<string, Group>();
    const per = new Map<Kind, { type: string; matches: number; distinct: number }>();
    const every: Group[] = [];
    let line = 1;
    let seen = 0;
    let unclear = 0;
    for (const h of hits) {
      for (; seen < h.at; seen++) if (text.charCodeAt(seen) === 10) line++;
      if (h.kind === 'date' && h.norm.startsWith('ambiguous')) unclear++;
      let row = per.get(h.kind);
      if (!row) {
        row = { type: KINDS[h.kind], matches: 0, distinct: 0 };
        per.set(h.kind, row);
      }
      row.matches++;
      const k = `${h.kind} ${h.norm}`;
      const g = groups.get(k);
      if (g) g.count++;
      else {
        groups.set(k, { hit: h, count: 1, line });
        row.distinct++;
      }
      if (!dedupe) every.push({ hit: h, count: 1, line });
    }
    const rows = dedupe ? [...groups.values()] : every;
    if (order === 'frequent') rows.sort((a, b) => b.count - a.count || a.hit.at - b.hit.at);
    if (order === 'alpha') {
      const key = (g: Group) => (normalized ? g.hit.norm : g.hit.text).toLowerCase();
      rows.sort((a, b) => {
        const [x, y] = [key(a), key(b)];
        return x < y ? -1 : x > y ? 1 : a.hit.at - b.hit.at;
      });
    }
    const notes: string[] = [];
    if (!hits.length)
      notes.push(
        find === 'all'
          ? 'Nothing recognized in this text.'
          : `No ${KINDS[find].replace(/^[A-Z][a-z]/, (w) => w.toLowerCase())} found.`,
      );
    if (unclear)
      notes.push(
        `${plural(unclear, 'date')} could be month-first or day-first. Choose an order under More options.`,
      );
    if (rows.length > ROWS)
      notes.push(
        `The table shows the first ${ROWS} of ${rows.length} rows. The list above is complete.`,
      );
    const shown = rows.slice(0, ROWS);
    return {
      found: hits.length,
      unique: groups.size,
      note: notes.length ? notes.join(' ') : null,
      list: rows.map((g) => (normalized ? g.hit.norm : g.hit.text)).join('\n'),
      summary: (Object.keys(KINDS) as Kind[]).filter((k) => per.has(k)).map((k) => per.get(k)!),
      items: shown.map((g) => ({
        type: KINDS[g.hit.kind],
        value: g.hit.text,
        normal: g.hit.norm,
        count: g.count,
        line: g.line,
      })),
      positions: shown.map((g) => ({ kind: g.hit.kind, start: g.hit.at, end: g.hit.end })),
    };
  },
  checks: {
    'Summary adds up': (o) =>
      o.summary.reduce((n, r) => n + r.matches, 0) === o.found &&
      o.summary.reduce((n, r) => n + r.distinct, 0) === o.unique,
  },
  probes: [
    { text: 'a.'.repeat(1500) },
    { text: '1,'.repeat(1500) },
    { text: 'a@'.repeat(1500) },
    { text: `${'1 May '.repeat(400)}2026` },
    { text: `http://${')'.repeat(1500)}` },
    { text: Array.from({ length: 400 }, (_, i) => `${i} `).join(''), order: 'alpha' },
  ],
  examples: [
    {
      title: 'Everything in a support message',
      inputs: {
        text: 'From dana@example.com on 2026-11-04: server 192.0.2.17 went down.\nSee https://status.example.com/incidents/88 for details. Refund of $1,250.00 approved for 3 seats.\ncc @ops_team and dana@example.com #outage',
      },
      outputs: {
        found: 9,
        unique: 8,
        items: [
          { value: 'dana@example.com', count: 2, line: 1 },
          { value: '2026-11-04' },
          { value: '192.0.2.17' },
          { value: 'https://status.example.com/incidents/88', line: 2 },
          { value: '$1,250.00', normal: '$1250' },
          { value: '3' },
          { value: '@ops_team' },
          { value: '#outage' },
        ],
      },
    },
    {
      title: 'Unique emails from a thread',
      inputs: {
        text: 'To: Priya <priya@example.org>, "Lee, Sam" <sam.lee+ops@Example.org>\nCc: priya@example.org; mailto:jo@sub.example.net.',
        find: 'email',
      },
      outputs: {
        found: 4,
        unique: 3,
        list: 'priya@example.org\nsam.lee+ops@Example.org\njo@sub.example.net',
      },
    },
    {
      title: 'Busiest addresses in a log',
      inputs: {
        text: '10.0.0.8 GET / 200\n203.0.113.5 POST /login 401\n203.0.113.5 POST /login 401\n999.1.1.1 ignored\n203.0.113.5:51544 closed',
        find: 'ipv4',
        order: 'frequent',
      },
      outputs: { list: '203.0.113.5\n10.0.0.8', items: [{ count: 3 }, { count: 1 }] },
    },
    {
      title: 'Normalize mixed dates',
      inputs: {
        text: 'Signed 4 March 2026, due 04/05/2026, renewed on Jan 9th, 2027.',
        find: 'date',
        dateOrder: 'dmy',
        normalized: true,
      },
      outputs: { list: '2026-03-04\n2026-05-04\n2027-01-09' },
    },
    {
      title: 'Amounts in several currencies',
      inputs: {
        text: 'Budget €2.5 million, deposit 1.200,50 €, fee USD 40, and £15 shipping.',
        find: 'currency',
        normalized: true,
      },
      outputs: { list: '2500000 EUR\n1200.5 EUR\n40 USD\n15 GBP' },
    },
  ],
});
