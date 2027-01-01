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
  suffixed,
  tableInput,
  toGrid,
} from '../_shared/w1-table-load';
import { columnList, findColumn, keyOf } from '../_shared/w1-table-ops';

const fold = (c: Cell) => (typeof c === 'string' ? c.trim().toLowerCase() : c);

function index(rows: Cell[][], cols: number[], loose: boolean) {
  const keys: (string | null)[] = [];
  const map = new Map<string, number[]>();
  let repeated = 0;
  rows.forEach((r, i) => {
    if (cols.some((j) => r[j] === null)) {
      keys.push(null);
      return;
    }
    const k = keyOf(r, cols, loose ? fold : undefined);
    keys.push(k);
    const at = map.get(k);
    if (at) {
      if (at.length === 1) repeated++;
      at.push(i);
    } else map.set(k, [i]);
  });
  return { keys, map, repeated };
}

const customers = `id,name,city
1,Ana,Lisbon
2,Ben,Oslo
3,Chen,Taipei
4,Dev,Pune`;
const orders = `order,id,total
A10,1,120
A11,3,80
A12,1,45
A13,7,60`;

export default defineFormula({
  title: 'Table join',
  summary:
    'Joins two CSV or JSON tables on matching key columns and lists the rows left unmatched.',
  about:
    "Combines two tables the way a SQL equi-join does. An anti join keeps the rows of one table that have no match in the other. Rows whose key is partly empty never match. Repeated keys produce every combination of rows unless you choose otherwise. Each key appears once in the result, under its left name, and other columns found in both tables get _left and _right suffixes. Keys match exactly, though 1 and 1.0 are the same number. Decimals of any length are numbers; values of 1e15 or more, in any notation, stay text so long IDs keep every digit. Results follow the left table's order, or the right table's for a right join. Each table may have 1000 rows, 40 columns, and 8000 cells; a result over 1000 rows, 60 columns, or 10,000 cells is refused. Reads CSV, TSV, or a JSON array of objects.",
  tags: [
    'csv',
    'join csv',
    'merge tables',
    'vlookup',
    'left join',
    'inner join',
    'anti join',
    'how to combine two csv files',
  ],
  sources: [
    {
      title: 'PostgreSQL documentation: Joined Tables',
      url: 'https://www.postgresql.org/docs/current/queries-table-expressions.html',
    },
    RFC4180,
  ],
  inputs: {
    left: tableInput('Left table', 15000),
    right: tableInput('Right table', 15000),
    keys: f.text({
      label: 'Join on',
      maxLength: 500,
      help: 'One or more key columns, separated by commas.',
    }),
    how: f.choice({
      label: 'Join type',
      default: 'inner',
      options: {
        inner: 'Inner: matching rows only',
        left: 'Left: keep every left row',
        right: 'Right: keep every right row',
        full: 'Full: keep every row',
        anti: 'Anti: left rows with no match',
        rightAnti: 'Right anti: right rows with no match',
      },
    }),
    rightKeys: f.text({
      label: 'Key columns in the right table',
      default: '',
      maxLength: 500,
      advanced: true,
      help: 'Only when the names differ. List them in the same order as the left keys.',
    }),
    duplicates: f.choice({
      label: 'Repeated keys',
      default: 'all',
      advanced: true,
      options: {
        all: 'Combine every match',
        first: 'Use the first match only',
        refuse: 'Refuse repeated keys',
      },
    }),
    loose: f.boolean({
      label: 'Ignore case and outer spaces in keys',
      default: false,
      advanced: true,
    }),
  },
  outputs: {
    rowCount: f.integer({ label: 'Rows in result' }),
    matched: f.integer({ label: 'Matched pairs' }),
    leftOnly: f.integer({ label: 'Unmatched left rows' }),
    rightOnly: f.integer({ label: 'Unmatched right rows' }),
    notes: notesOutput(),
    result: gridOutput('Joined table'),
    unmatchedLeft: gridOutput('Unmatched rows from the left'),
    unmatchedRight: gridOutput('Unmatched rows from the right'),
  },
  compute: ({ left, right, keys, how, rightKeys, duplicates, loose }) => {
    const L = loadTable(left, 'left', 'Left table');
    const R = loadTable(right, 'right', 'Right table');
    const lk = columnList(L.columns, keys, 'keys');
    check(lk.length, 'Name at least one key column.', 'keys');
    const rk = rightKeys.trim()
      ? columnList(R.columns, rightKeys, 'rightKeys')
      : lk.map((j) => {
          const k = findColumn(R.columns, L.columns[j]);
          if (k < 0)
            refuse(
              `The right table has no column "${L.columns[j]}". If its key has another name, give that under More options.`,
              'keys',
            );
          return k;
        });
    check(
      rk.length === lk.length,
      'Give the same number of key columns for both tables.',
      'rightKeys',
    );

    const a = index(L.rows, lk, loose);
    const b = index(R.rows, rk, loose);
    const notes = [
      ...L.notes.map((n) => `Left table: ${n}`),
      ...R.notes.map((n) => `Right table: ${n}`),
    ];
    for (const [side, x, cols, T] of [
      ['left', a, lk, L],
      ['right', b, rk, R],
    ] as const) {
      if (!x.repeated) continue;
      if (duplicates === 'refuse') {
        const at = [...x.map.values()].find((v) => v.length > 1)![0];
        const shown = clip(cols.map((j) => String(T.rows[at][j])).join(', '));
        refuse(`The ${side} table repeats the key "${shown}".`, side);
      }
      notes.push(`The ${side} table repeats ${plural(x.repeated, 'key')}.`);
    }
    const blank = a.keys.filter((k) => k === null).length + b.keys.filter((k) => k === null).length;
    if (blank) notes.push(`${plural(blank, 'row')} with an empty key can't match.`);

    const hits = (k: string | null, m: Map<string, number[]>) =>
      k === null ? undefined : m.get(k);
    const leftOut = L.rows.filter((_, i) => !hits(a.keys[i], b.map));
    const rightOut = R.rows.filter((_, i) => !hits(b.keys[i], a.map));
    const width = (n: number) => (duplicates === 'first' ? 1 : n);
    let matched = 0;
    for (const [k, xs] of a.map) {
      const ys = b.map.get(k);
      if (!ys) continue;
      matched += how === 'right' ? ys.length * width(xs.length) : xs.length * width(ys.length);
    }

    let columns: string[];
    let rows: Cell[][];
    if (how === 'anti' || how === 'rightAnti') {
      columns = how === 'anti' ? L.columns : R.columns;
      rows = how === 'anti' ? leftOut : rightOut;
    } else {
      const keepL = how === 'left' || how === 'full';
      const keepR = how === 'right' || how === 'full';
      const extra = R.columns.map((_, j) => j).filter((j) => !rk.includes(j));
      const total = matched + (keepL ? leftOut.length : 0) + (keepR ? rightOut.length : 0);
      const w = L.columns.length + extra.length;
      check(w <= 60, `The result would have ${w} columns. The limit is 60.`, 'right');
      check(
        total <= MAX.rows && total * w <= 10000,
        `The join would produce ${total} rows of ${w} columns. The limit is ${MAX.rows} rows and 10000 cells.${a.repeated || b.repeated ? ' Repeated keys multiply rows; try using the first match only.' : ''}`,
      );
      const clash = new Set(extra.map((j) => R.columns[j].toLowerCase()));
      const leftNames = new Set(L.columns.map((c) => c.toLowerCase()));
      const taken = new Set<string>();
      const lcols = L.columns.map((c, j) =>
        freeName(!lk.includes(j) && clash.has(c.toLowerCase()) ? suffixed(c, '_left') : c, taken),
      );
      const rcols = extra.map((j) => {
        const c = R.columns[j];
        return freeName(leftNames.has(c.toLowerCase()) ? suffixed(c, '_right') : c, taken);
      });
      columns = [...lcols, ...rcols];
      const slot = lk.map((j, i) => [j, rk[i]]);
      const make = (l: Cell[] | null, r: Cell[] | null): Cell[] => {
        const out: Cell[] = l ? l.slice() : new Array(L.columns.length).fill(null);
        if (!l && r) for (const [j, k] of slot) out[j] = r[k];
        for (const j of extra) out.push(r ? r[j] : null);
        return out;
      };
      rows = [];
      if (how === 'right')
        R.rows.forEach((r, i) => {
          const xs = hits(b.keys[i], a.map);
          if (!xs) rows.push(make(null, r));
          else for (let n = 0; n < width(xs.length); n++) rows.push(make(L.rows[xs[n]], r));
        });
      else {
        L.rows.forEach((l, i) => {
          const ys = hits(a.keys[i], b.map);
          if (ys) for (let n = 0; n < width(ys.length); n++) rows.push(make(l, R.rows[ys[n]]));
          else if (keepL) rows.push(make(l, null));
        });
        if (keepR) for (const r of rightOut) rows.push(make(null, r));
      }
    }
    return {
      rowCount: rows.length,
      matched,
      leftOnly: leftOut.length,
      rightOnly: rightOut.length,
      notes: notesText(notes),
      result: toGrid(columns, rows, 70000),
      unmatchedLeft: toGrid(L.columns, how === 'anti' ? [] : leftOut, 45000),
      unmatchedRight: toGrid(R.columns, how === 'rightAnti' ? [] : rightOut, 45000),
    };
  },
  checks: {
    'Row count follows from the join type': (o, i) =>
      o.rowCount ===
      {
        inner: o.matched,
        left: o.matched + o.leftOnly,
        right: o.matched + o.rightOnly,
        full: o.matched + o.leftOnly + o.rightOnly,
        anti: o.leftOnly,
        rightAnti: o.rightOnly,
      }[i.how],
    'Column names are unique': (o) =>
      new Set(o.result.columns.map((c) => c.toLowerCase())).size === o.result.columns.length,
  },
  probes: [
    {
      left: `id,a\n${Array.from({ length: 1000 }, (_, i) => `${i},x${i}`).join('\n')}`,
      right: `id,b\n${Array.from({ length: 1000 }, (_, i) => `${i + 300},y`).join('\n')}`,
      how: 'left',
    },
    {
      left: `id,a\n${'1,x\n'.repeat(500)}`,
      right: `id,b\n${'1,y\n'.repeat(500)}`,
    },
  ],
  examples: [
    {
      title: 'Customers with their orders',
      inputs: { left: customers, right: orders, keys: 'id', how: 'left' },
      outputs: {
        rowCount: 5,
        matched: 3,
        leftOnly: 2,
        rightOnly: 1,
        result: {
          columns: ['id', 'name', 'city', 'order', 'total'],
          rows: [
            [1, 'Ana', 'Lisbon', 'A10', 120],
            [1, 'Ana', 'Lisbon', 'A12', 45],
            [2, 'Ben', 'Oslo', null, null],
            [3, 'Chen', 'Taipei', 'A11', 80],
            [4, 'Dev', 'Pune', null, null],
          ],
        },
      },
    },
    {
      title: 'Customers who never ordered',
      inputs: { left: customers, right: orders, keys: 'id', how: 'anti' },
      outputs: {
        rowCount: 2,
        result: {
          rows: [
            [2, 'Ben', 'Oslo'],
            [4, 'Dev', 'Pune'],
          ],
        },
      },
    },
    {
      title: 'Full join on two columns',
      inputs: {
        left: 'store,month,sales\nA,Jan,100\nA,Feb,120\nB,Jan,90',
        right: 'store,month,sales\nA,Jan,95\nB,Jan,90\nB,Feb,70',
        keys: 'store, month',
        how: 'full',
      },
      outputs: {
        rowCount: 4,
        result: {
          columns: ['store', 'month', 'sales_left', 'sales_right'],
          rows: [
            ['A', 'Jan', 100, 95],
            ['A', 'Feb', 120, null],
            ['B', 'Jan', 90, 90],
            ['B', 'Feb', null, 70],
          ],
        },
      },
    },
    {
      title: 'Differently named keys in JSON',
      inputs: {
        left: '[{"sku":"X1","item":"Lamp"},{"sku":"X2","item":"Desk"}]',
        right: 'code,stock\nx1,14\nX3,2',
        keys: 'sku',
        rightKeys: 'code',
        how: 'right',
        loose: true,
      },
      outputs: {
        result: {
          columns: ['sku', 'item', 'stock'],
          rows: [
            ['X1', 'Lamp', 14],
            ['X3', null, 2],
          ],
        },
      },
    },
  ],
  refusals: [
    {
      inputs: { left: customers, right: orders, keys: 'id', duplicates: 'refuse' },
      message: 'repeats the key',
    },
    {
      inputs: { left: customers, right: orders, keys: 'city' },
      message: 'right table has no column',
    },
  ],
});
