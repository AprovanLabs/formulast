import { dayNumber, defineFormula, f, readDateTime, readDay } from 'formulast';
import {
  type Cell,
  clip,
  gridOutput,
  loadTable,
  notesOutput,
  notesText,
  RFC4180,
  tableInput,
} from '../_shared/w1-table-load';
import { compare, keyOf } from '../_shared/w1-table-ops';

const MARKERS = new Set(['na', 'n/a', 'null', 'nan', 'none', 'nil', '-', '?']);
const SHOWN = 200;

interface Moment {
  kind: string;
  /** Seconds, in UTC when zoned. */
  at: number;
  /** Fractional digits without trailing zeros. */
  frac: string;
}

const STAMP =
  /^(\d{4}-\d\d-\d\d)[Tt ](\d\d:\d\d)(?::(\d\d)(?:[.,](\d+))?)?(?:([Zz])|([+-])(\d\d)(?::?(\d\d))?)?$/;

/** Reads an ISO 8601 date or datetime, with optional fractional seconds and UTC offset. */
function momentOf(s: string): Moment | null {
  if (s.length < 10 || s.charCodeAt(4) !== 45) return null;
  if (s.length === 10)
    return readDay(s) ? { kind: 'date', at: dayNumber(s) * 86400, frac: '' } : null;
  if (s.length < 16) return null;
  const m = STAMP.exec(s);
  if (!m) return null;
  let at = readDateTime(`${m[1]}T${m[2]}:${m[3] ?? '00'}`);
  if (at === null) return null;
  const digits = m[4] ?? '';
  let end = digits.length;
  while (end > 0 && digits[end - 1] === '0') end--;
  const frac = digits.slice(0, end);
  if (m[6]) {
    const h = +m[7];
    const min = +(m[8] ?? 0);
    if (h > 23 || min > 59) return null;
    at -= (m[6] === '-' ? -1 : 1) * (h * 3600 + min * 60);
  }
  return { kind: m[5] || m[6] ? 'zoned' : 'datetime', at, frac };
}

const before = (a: Moment, b: Moment) => a.at < b.at || (a.at === b.at && a.frac < b.frac);

function kindOf(c: Cell, m: Moment | null): string {
  if (typeof c === 'number') return Number.isInteger(c) ? 'integer' : 'number';
  if (typeof c === 'boolean') return 'boolean';
  return m ? m.kind : 'text';
}

function infer(kinds: Set<string>): string {
  if (!kinds.size) return 'empty';
  if (kinds.size === 1) return [...kinds][0];
  const only = (...ks: string[]) => [...kinds].every((k) => ks.includes(k));
  if (only('integer', 'number')) return 'number';
  if (only('date', 'datetime')) return 'datetime';
  return 'mixed';
}

/** Linear interpolation between closest ranks of sorted values. */
function q(s: number[], p: number) {
  const at = (s.length - 1) * p;
  const i = Math.floor(at);
  return i + 1 < s.length ? s[i] + (s[i + 1] - s[i]) * (at - i) : s[i];
}

const short = (c: Cell) => (typeof c === 'string' ? clip(c, 100) : c);

const orders = `order,customer,date,items,total,paid
A1001,Ana,2026-04-01,2,38.5,true
A1002,Ben,2026-04-01,2,22,true
A1003,Ana,2026-04-02,3,41,false
A1004,Chen,2026-04-03,,35.25,true
A1005,Dev,2026-04-03,2,29.75,true
A1006,Ana,2026-04-05,14,260,true
A1007,Ben,2026-04-06,2,44,true
A1007,Ben,2026-04-06,2,44,true`;

export default defineFormula({
  title: 'Table profile',
  summary:
    'Describes each column of a CSV or JSON table: type, gaps, range, outliers, and common values.',
  about:
    'Infers each column as integer, number, boolean, date (YYYY-MM-DD), datetime, text, mixed, or empty. Datetimes are ISO 8601 and may have fractional seconds and UTC offsets, which are compared as instants; mixing values with and without offsets gives mixed. Codes with leading zeros stay text. Decimals of any length are numbers; values of 1e15 or more, in any notation, stay text so long IDs keep every digit. Empty and whitespace-only cells are missing. Outliers lie beyond 1.5 times the interquartile range from the quartiles, which use linear interpolation, and need at least four numbers. Most common is blank when no value repeats; ties go to the value seen first. A duplicate row repeats an earlier row exactly. Reads CSV, TSV, or a JSON array of objects up to 1000 rows, 40 columns, and 8000 cells. Short rows are padded and repeated headers get a suffix.',
  tags: [
    'csv',
    'data profiling',
    'describe data',
    'missing values',
    'outliers',
    'data quality',
    'how to inspect a csv',
    'duplicate rows',
  ],
  equation: 'IQR = Q3 − Q1\nlower fence = Q1 − 1.5 × IQR\nupper fence = Q3 + 1.5 × IQR',
  sources: [
    { title: 'J. W. Tukey, Exploratory Data Analysis (1977)' },
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods: What are outliers in the data?',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section1/prc16.htm',
    },
    RFC4180,
  ],
  inputs: {
    table: tableInput(),
    markers: f.boolean({
      label: 'Treat NA, null, and similar as missing',
      default: false,
      advanced: true,
      help: 'Counts NA, N/A, null, NaN, none, nil, -, and ? as missing, in any case.',
    }),
  },
  outputs: {
    rowCount: f.integer({ label: 'Rows' }),
    columnCount: f.integer({ label: 'Columns' }),
    missingCells: f.integer({ label: 'Missing cells' }),
    duplicateRows: f.integer({ label: 'Duplicate rows' }),
    outlierCount: f.integer({ label: 'Outliers' }),
    notes: notesOutput(),
    profile: gridOutput('Columns', 'Long text values are shortened to 100 characters.'),
    outliers: f.table({
      label: 'Outlying values',
      help: 'Row 1 is the first row after the header. At most 200 are listed.',
      columns: {
        column: f.text({ label: 'Column' }),
        row: f.integer({ label: 'Row' }),
        value: f.number({ label: 'Value' }),
        low: f.number({ label: 'Lower fence' }),
        high: f.number({ label: 'Upper fence' }),
      },
    }),
    duplicates: f.table({
      label: 'Repeated rows',
      help: 'At most 200 are listed.',
      columns: {
        row: f.integer({ label: 'Row' }),
        sameAs: f.integer({ label: 'Same as row' }),
      },
    }),
  },
  compute: ({ table, markers }) => {
    const t = loadTable(table, 'table');
    const { columns, notes } = t;
    const rows = markers
      ? t.rows.map((r) =>
          r.map((c) => (typeof c === 'string' && MARKERS.has(c.trim().toLowerCase()) ? null : c)),
        )
      : t.rows;
    let missingCells = 0;
    let outlierCount = 0;
    const outliers: { column: string; row: number; value: number; low: number; high: number }[] =
      [];

    const profile = columns.map((name, j): Cell[] => {
      const counts = new Map<string, { v: Cell; n: number; m: Moment | null }>();
      const kinds = new Set<string>();
      const nums: number[] = [];
      let missing = 0;
      for (const r of rows) {
        const c = r[j];
        if (c === null) {
          missing++;
          continue;
        }
        if (typeof c === 'number') nums.push(c);
        // The prefix avoids slow Map lookups on small integer strings in the sandbox.
        const k = `v${c}`;
        const e = counts.get(k);
        if (e) e.n++;
        else {
          const m = typeof c === 'string' ? momentOf(c) : null;
          counts.set(k, { v: c, n: 1, m });
          kinds.add(kindOf(c, m));
        }
      }
      missingCells += missing;
      const type = infer(kinds);
      let top: Cell = null;
      let times = 1;
      for (const e of counts.values())
        if (e.n > times) {
          top = e.v;
          times = e.n;
        }
      let lo: Cell = null;
      let hi: Cell = null;
      let avg: Cell = null;
      let mid: Cell = null;
      let odd: Cell = null;
      if (type === 'integer' || type === 'number') {
        nums.sort((a, b) => a - b);
        lo = nums[0];
        hi = nums[nums.length - 1];
        let total = 0;
        for (const x of nums) total += x;
        avg = total / nums.length;
        mid = q(nums, 0.5);
        if (nums.length >= 4) {
          const q1 = q(nums, 0.25);
          const q3 = q(nums, 0.75);
          const low = q1 - 1.5 * (q3 - q1);
          const high = q3 + 1.5 * (q3 - q1);
          let n = 0;
          rows.forEach((r, i) => {
            const v = r[j];
            if (typeof v === 'number' && (v < low || v > high)) {
              n++;
              if (outliers.length < SHOWN)
                outliers.push({ column: name, row: i + 1, value: v, low, high });
            }
          });
          odd = n;
          outlierCount += n;
        }
      } else if (type === 'date' || type === 'datetime' || type === 'zoned') {
        let first: Moment | null = null;
        let last: Moment | null = null;
        for (const { v, m } of counts.values()) {
          if (!first || before(m!, first)) {
            first = m;
            lo = v;
          }
          if (!last || before(last, m!)) {
            last = m;
            hi = v;
          }
        }
      } else if (type === 'text') {
        for (const { v } of counts.values()) {
          if (lo === null) lo = hi = v;
          else {
            if (compare(v, lo) < 0) lo = v;
            if (compare(v, hi) > 0) hi = v;
          }
        }
      }
      return [
        name,
        type === 'zoned' ? 'datetime' : type,
        missing,
        counts.size,
        short(lo),
        short(hi),
        avg,
        mid,
        odd,
        short(top),
        top === null ? null : times,
      ];
    });

    const all = columns.map((_, j) => j);
    const first = new Map<string, number>();
    const duplicates: { row: number; sameAs: number }[] = [];
    let duplicateRows = 0;
    rows.forEach((r, i) => {
      const k = keyOf(r, all);
      const at = first.get(k);
      if (at === undefined) first.set(k, i + 1);
      else {
        duplicateRows++;
        if (duplicates.length < SHOWN) duplicates.push({ row: i + 1, sameAs: at });
      }
    });
    if (outlierCount > SHOWN) notes.push(`Only the first ${SHOWN} outliers are listed.`);
    if (duplicateRows > SHOWN) notes.push(`Only the first ${SHOWN} duplicate rows are listed.`);
    return {
      rowCount: rows.length,
      columnCount: columns.length,
      missingCells,
      duplicateRows,
      outlierCount,
      notes: notesText(notes),
      profile: {
        columns: [
          'Column',
          'Type',
          'Missing',
          'Distinct',
          'Min',
          'Max',
          'Mean',
          'Median',
          'Outliers',
          'Most common',
          'Times seen',
        ],
        rows: profile,
      },
      outliers,
      duplicates,
    };
  },
  checks: {
    'One profile row per column': (o) => o.profile.rows.length === o.columnCount,
    'Missing cells add up': (o) =>
      o.profile.rows.reduce((n, r) => n + (r[2] as number), 0) === o.missingCells,
  },
  probes: [
    {
      table: `a,b,c,d,e\n${Array.from({ length: 1000 }, (_, i) => Array.from({ length: 5 }, (_, j) => (i * 7 + j) % 1000).join(',')).join('\n')}`,
    },
    {
      table: `${Array.from({ length: 10 }, (_, j) => `c${j}`).join(',')}\n${Array.from({ length: 500 }, (_, i) => Array.from({ length: 10 }, (_, j) => (i * 7 + j) % 97).join(',')).join('\n')}`,
    },
    {
      table: `a,b,c\n${Array.from({ length: 600 }, (_, i) => `2026-01-${10 + (i % 20)},w${i},${i % 9}`).join('\n')}`,
    },
  ],
  examples: [
    {
      title: 'A week of orders',
      inputs: { table: orders },
      outputs: {
        rowCount: 8,
        columnCount: 6,
        missingCells: 1,
        duplicateRows: 1,
        outlierCount: 2,
        profile: {
          rows: [
            ['order', 'text', 0, 7, 'A1001', 'A1007', null, null, null, 'A1007', 2],
            ['customer', 'text', 0, 4, 'Ana', 'Dev', null, null, null, 'Ana', 3],
            ['date', 'date', 0, 5, '2026-04-01', '2026-04-06', null, null, null, '2026-04-01', 2],
            ['items', 'integer', 1, 3, 2, 14, 27 / 7, 2, 1, 2, 5],
            ['total', 'number', 0, 7, 22, 260, 64.3125, 39.75, 1, 44, 2],
            ['paid', 'boolean', 0, 2, null, null, null, null, null, true, 7],
          ],
        },
        duplicates: [{ row: 8, sameAs: 7 }],
      },
    },
    {
      title: 'Survey answers with NA markers',
      inputs: {
        table: 'zip;age;plan\n02134;34;basic\n10001;N/A;pro\n60614;51;basic\n94110;28;',
        markers: true,
      },
      outputs: {
        missingCells: 2,
        profile: {
          rows: [
            ['zip', 'text', 0, 4, '02134', '94110', null, null, null, null, null],
            ['age', 'integer', 1, 3, 28, 51, 113 / 3, 34, null, null, null],
            ['plan', 'text', 1, 2, 'basic', 'pro', null, null, null, 'basic', 2],
          ],
        },
      },
    },
    {
      title: 'Messy JSON export',
      inputs: {
        table:
          '[{"id":1,"weight":"n/a","seen":"2026-01-05T08:30"},{"id":2,"weight":4.5,"seen":"2026-01-04T17:00"},{"id":3,"weight":5,"note":null}]',
      },
      outputs: {
        rowCount: 3,
        columnCount: 4,
        missingCells: 4,
        profile: {
          rows: [
            ['id', 'integer', 0, 3, 1, 3, 2, 2, null, null, null],
            ['weight', 'mixed', 0, 3, null, null, null, null, null, null, null],
            [
              'seen',
              'datetime',
              1,
              2,
              '2026-01-04T17:00',
              '2026-01-05T08:30',
              null,
              null,
              null,
              null,
              null,
            ],
            ['note', 'empty', 3, 0, null, null, null, null, null, null, null],
          ],
        },
      },
    },
  ],
  refusals: [
    { inputs: { table: 'a,b\n1,2,3' }, message: 'has 3 cells' },
    { inputs: { table: '[{"a": 1},' }, message: 'not valid JSON' },
  ],
});
