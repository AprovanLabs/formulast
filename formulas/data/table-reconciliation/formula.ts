import { check, defineFormula, f, plural, refuse } from 'formulast';
import {
  type Cell,
  clip,
  freeName,
  gridOutput,
  loadTable,
  MAX,
  notesOutput,
  notesText,
  RFC4180,
  tableInput,
  toGrid,
} from '../_shared/w1-table-load';
import { columnList, findColumn, keyOf } from '../_shared/w1-table-ops';

const before = `invoice,vendor,amount,status
INV-101,Acme,1250.00,open
INV-102,Birch,480.00,paid
INV-103,Cedar,990.50,open
INV-104,Dune,75.00,open`;
const after = `invoice,vendor,amount,status
INV-101,Acme,1250.00,paid
INV-102,Birch,480.00,paid
INV-103,Cedar Ltd,1090.50,open
INV-105,Elm,300.00,open`;

export default defineFormula({
  title: 'Table reconciliation',
  summary:
    'Compares two versions of a table by key and reports added, removed, and changed rows and cells.',
  about:
    'Pairs rows of two tables that share a key and lists every cell that differs. Columns pair by name, ignoring case; columns found in only one table are reported and skipped. Rows that repeat a key pair up in the order they appear, and leftovers count as added or removed, unless you choose to refuse them. Empty keys pair with each other. A numeric tolerance forgives differences up to that amount in compared cells, never in keys. Ignoring whitespace trims the ends and collapses runs inside. Values compare as written, except that equal numbers such as 5 and 5.0 match. Decimals of any length are numbers; values of 1e15 or more, in any notation, stay text so long IDs keep every digit. Each table may have 1000 rows, 40 columns, and 8000 cells. Reads CSV, TSV, or a JSON array of objects.',
  tags: [
    'csv',
    'csv diff',
    'compare csv',
    'reconciliation',
    'data comparison',
    'how to compare two tables',
    'find differences',
  ],
  sources: [RFC4180],
  inputs: {
    before: tableInput('Original table', 15000),
    after: tableInput('New table', 15000),
    keys: f.text({
      label: 'Match rows by',
      maxLength: 500,
      help: 'One or more key columns found in both tables, separated by commas.',
    }),
    tolerance: f.number({
      label: 'Numeric tolerance',
      default: 0,
      min: 0,
      max: 1e12,
      help: 'Numbers this close or closer count as equal.',
    }),
    ignoreCase: f.boolean({ label: 'Ignore case', default: false }),
    ignoreSpace: f.boolean({ label: 'Ignore extra whitespace', default: false }),
    compare: f.text({
      label: 'Only compare these columns',
      default: '',
      maxLength: 1000,
      advanced: true,
      help: 'Separated by commas. Blank compares every shared column.',
    }),
    duplicates: f.choice({
      label: 'Repeated keys',
      default: 'pair',
      advanced: true,
      options: { pair: 'Pair in order of appearance', refuse: 'Refuse repeated keys' },
    }),
  },
  outputs: {
    differences: f.integer({
      label: 'Rows that differ',
      help: 'Added, removed, and changed rows together.',
    }),
    addedCount: f.integer({ label: 'Added' }),
    removedCount: f.integer({ label: 'Removed' }),
    changedCount: f.integer({ label: 'Changed' }),
    unchangedCount: f.integer({ label: 'Unchanged' }),
    cellsChanged: f.integer({ label: 'Cells changed' }),
    notes: notesOutput(),
    changes: gridOutput('Changed cells', 'Difference is the new number minus the original.'),
    added: gridOutput('Added rows'),
    removed: gridOutput('Removed rows'),
    onlyBefore: f.list({ label: 'Columns only in the original', of: f.text({ label: 'Column' }) }),
    onlyAfter: f.list({ label: 'Columns only in the new table', of: f.text({ label: 'Column' }) }),
  },
  compute: ({ before, after, keys, tolerance, ignoreCase, ignoreSpace, compare, duplicates }) => {
    const A = loadTable(before, 'before', 'Original table');
    const B = loadTable(after, 'after', 'New table');
    const notes = [
      ...A.notes.map((n) => `Original table: ${n}`),
      ...B.notes.map((n) => `New table: ${n}`),
    ];
    const ak = columnList(A.columns, keys, 'keys');
    check(ak.length, 'Name at least one key column.', 'keys');
    const other = (j: number, field: string) => {
      const k = findColumn(B.columns, A.columns[j]);
      if (k < 0) refuse(`The new table has no column "${A.columns[j]}".`, field);
      return k;
    };
    const bk = ak.map((j) => other(j, 'keys'));
    const onlyBefore = A.columns.filter((c) => findColumn(B.columns, c) < 0);
    const onlyAfter = B.columns.filter((c) => findColumn(A.columns, c) < 0);
    const chosen = compare.trim()
      ? columnList(A.columns, compare, 'compare')
      : A.columns.map((_, j) => j).filter((j) => findColumn(B.columns, A.columns[j]) >= 0);
    const pairs = chosen.filter((j) => !ak.includes(j)).map((j) => [j, other(j, 'compare')]);
    if (!pairs.length) notes.push('No shared columns to compare besides the keys.');

    const norm = (c: Cell): Cell => {
      if (typeof c !== 'string') return c;
      let s = c;
      if (ignoreSpace) s = s.trim().replace(/\s+/g, ' ');
      return ignoreCase ? s.toLowerCase() : s;
    };
    const same = (x: Cell, y: Cell) => {
      if (x === y) return true;
      if (x === null || y === null) return false;
      if (typeof x === 'number' && typeof y === 'number') {
        // Allow for binary rounding, so that 1.1 and 1.2 are within 0.1.
        const slack = tolerance > 0 ? 4 * Number.EPSILON * Math.max(Math.abs(x), Math.abs(y)) : 0;
        return Math.abs(x - y) <= tolerance + slack;
      }
      return String(norm(x)) === String(norm(y));
    };
    const group = (rows: Cell[][], cols: number[], side: string, field: string) => {
      const m = new Map<string, number[]>();
      let repeated = 0;
      rows.forEach((r, i) => {
        const k = keyOf(r, cols, ignoreCase || ignoreSpace ? norm : undefined);
        const at = m.get(k);
        if (!at) m.set(k, [i]);
        else {
          if (duplicates === 'refuse')
            refuse(
              `The ${side} table repeats the key "${clip(cols.map((j) => String(r[j] ?? '')).join(', '))}".`,
              field,
            );
          if (at.length === 1) repeated++;
          at.push(i);
        }
      });
      if (repeated)
        notes.push(
          `The ${side} table repeats ${plural(repeated, 'key')}; those rows were paired in order.`,
        );
      return m;
    };
    const ga = group(A.rows, ak, 'original', 'before');
    const gb = group(B.rows, bk, 'new', 'after');

    const removed: number[] = [];
    const added: number[] = [];
    const matched: [number, number][] = [];
    for (const [k, xs] of ga) {
      const ys = gb.get(k) ?? [];
      xs.forEach((x, n) => {
        if (n < ys.length) matched.push([x, ys[n]]);
        else removed.push(x);
      });
    }
    for (const [k, ys] of gb) {
      const have = ga.get(k)?.length ?? 0;
      for (let n = have; n < ys.length; n++) added.push(ys[n]);
    }
    matched.sort((p, q) => p[0] - q[0]);
    removed.sort((p, q) => p - q);
    added.sort((p, q) => p - q);

    const taken = new Set<string>();
    const head = [...ak.map((j) => A.columns[j]), 'column', 'before', 'after', 'difference'].map(
      (c) => freeName(c, taken),
    );
    const room = Math.min(MAX.rows, Math.floor(MAX.cells / head.length));
    const changes: Cell[][] = [];
    let size = 0;
    let full = false;
    let cellsChanged = 0;
    let changedCount = 0;
    for (const [x, y] of matched) {
      const ra = A.rows[x];
      const rb = B.rows[y];
      let any = false;
      for (const [i, j] of pairs) {
        const p = ra[i];
        const q = rb[j];
        if (same(p, q)) continue;
        any = true;
        cellsChanged++;
        if (full) continue;
        const row = [
          ...ak.map((c) => ra[c]),
          A.columns[i],
          p,
          q,
          typeof p === 'number' && typeof q === 'number' ? q - p : null,
        ];
        size += JSON.stringify(row).length;
        if (changes.length >= room || size > 60000) full = true;
        else changes.push(row);
      }
      if (any) changedCount++;
    }
    if (full)
      notes.push(`Only the first ${changes.length} of ${cellsChanged} changed cells are listed.`);
    return {
      differences: added.length + removed.length + changedCount,
      addedCount: added.length,
      removedCount: removed.length,
      changedCount,
      unchangedCount: matched.length - changedCount,
      cellsChanged,
      notes: notesText(notes),
      changes: { columns: head, rows: changes },
      added: toGrid(
        B.columns,
        added.map((i) => B.rows[i]),
        45000,
      ),
      removed: toGrid(
        A.columns,
        removed.map((i) => A.rows[i]),
        45000,
      ),
      onlyBefore,
      onlyAfter,
    };
  },
  checks: {
    'Totals add up': (o) =>
      o.differences === o.addedCount + o.removedCount + o.changedCount &&
      o.added.rows.length === o.addedCount &&
      o.removed.rows.length === o.removedCount &&
      o.cellsChanged >= o.changedCount,
  },
  probes: [
    {
      before: `invoice,a,b,c,d\n${Array.from({ length: 1000 }, (_, i) => `${i},1,2,3,x`).join('\n')}`,
      after: `invoice,a,b,c,d\n${Array.from({ length: 1000 }, (_, i) => `${i},2,3,4,Y`).join('\n')}`,
      ignoreCase: true,
      ignoreSpace: true,
    },
  ],
  examples: [
    {
      title: 'Invoices since last week',
      inputs: { before, after, keys: 'invoice' },
      outputs: {
        differences: 4,
        addedCount: 1,
        removedCount: 1,
        changedCount: 2,
        unchangedCount: 1,
        cellsChanged: 3,
        changes: {
          columns: ['invoice', 'column', 'before', 'after', 'difference'],
          rows: [
            ['INV-101', 'status', 'open', 'paid', null],
            ['INV-103', 'vendor', 'Cedar', 'Cedar Ltd', null],
            ['INV-103', 'amount', 990.5, 1090.5, 100],
          ],
        },
      },
    },
    {
      title: 'Ledger against bank with tolerance',
      inputs: {
        before:
          'date,ref,payee,amount\n2026-06-01,R1,City Power,84.20\n2026-06-01,R2,Grocer,51.37\n2026-06-03,R3,Rent Co,1500',
        after:
          'date,ref,payee,amount\n2026-06-01,R1,CITY POWER ,84.21\n2026-06-01,R2,grocer,51.37\n2026-06-03,R3,Rent  Co,1550',
        keys: 'date, ref',
        tolerance: 0.01,
        ignoreCase: true,
        ignoreSpace: true,
      },
      outputs: {
        differences: 1,
        unchangedCount: 2,
        changes: { rows: [['2026-06-03', 'R3', 'amount', 1500, 1550, 50]] },
      },
    },
    {
      title: 'Repeated keys and a new column',
      inputs: {
        before: '[{"sku":"P1","qty":2},{"sku":"P1","qty":5},{"sku":"P2","qty":1}]',
        after:
          '[{"sku":"P1","qty":2,"bin":"A"},{"sku":"P1","qty":6,"bin":"B"},{"sku":"P1","qty":1,"bin":"C"},{"sku":"P2","qty":1,"bin":"A"}]',
        keys: 'sku',
      },
      outputs: {
        addedCount: 1,
        changedCount: 1,
        unchangedCount: 2,
        onlyAfter: ['bin'],
        changes: { rows: [['P1', 'qty', 5, 6, 1]] },
      },
    },
  ],
  refusals: [
    {
      inputs: { before: 'id,v\n1,a\n1,b', after: 'id,v\n1,a', keys: 'id', duplicates: 'refuse' },
      message: 'repeats the key',
    },
    { inputs: { before, after: 'number,amount\n1,2', keys: 'invoice' }, message: 'has no column' },
  ],
});
