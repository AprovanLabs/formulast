import { check, defineFormula, f, median, refuse } from 'formulast';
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
  textOf,
  toGrid,
} from '../_shared/w1-table-load';
import {
  columnList,
  columnNamed,
  compare,
  compileFilter,
  FILTER_HELP,
  keyOf,
  order,
} from '../_shared/w1-table-ops';

const AGGS = {
  count: 'Count',
  sum: 'Sum',
  mean: 'Mean',
  median: 'Median',
  min: 'Minimum',
  max: 'Maximum',
  distinct: 'Distinct count',
};
type Agg = keyof typeof AGGS;
interface Measure {
  agg: Agg;
  col: number;
  name: string;
}

function aggregate(m: Measure, rows: Cell[][]): Cell {
  if (m.col < 0) return rows.length;
  const vals: Cell[] = [];
  for (const r of rows) if (r[m.col] !== null) vals.push(r[m.col]);
  switch (m.agg) {
    case 'count':
      return vals.length;
    case 'distinct':
      // The prefix avoids slow Set lookups on small integer strings in the sandbox.
      return new Set(vals.map((v) => `v${v}`)).size;
    case 'min':
    case 'max': {
      if (!vals.length) return null;
      let best = vals[0];
      const sign = m.agg === 'min' ? -1 : 1;
      for (const v of vals) if (compare(v, best) === sign) best = v;
      return best;
    }
    case 'sum': {
      let t = 0;
      for (const v of vals) t += v as number;
      return t;
    }
    case 'mean': {
      if (!vals.length) return null;
      let t = 0;
      for (const v of vals) t += v as number;
      return t / vals.length;
    }
    default:
      return vals.length ? median(vals as number[]) : null;
  }
}

const label = (c: Cell) => (c === null ? '(empty)' : textOf(c));

const sales = `region,product,units,revenue
North,Tea,12,48
South,Tea,8,32
North,Coffee,5,40
East,Tea,10,40
South,Coffee,7,56
North,Tea,6,24
East,Coffee,9,72`;

export default defineFormula({
  title: 'Table summary',
  summary: 'Filters, groups, and totals the rows of a CSV or JSON table, with an optional pivot.',
  about:
    'Groups rows by up to five columns and computes count, sum, mean, median, minimum, maximum, or distinct count. Count without a column counts rows; every other measure skips empty cells. A sum of no values is 0, while mean, median, minimum, and maximum are empty. Minimum and maximum also work on text and ISO dates, ordered by character code. Empty group values form their own group. Filters are case-sensitive, and empty cells match only "is empty". Numbers with currency signs, thousands separators, or leading zeros count as text. Decimals of any length are numbers; values of 1e15 or more, in any notation, stay text so long IDs keep every digit. Reads CSV, TSV, or a JSON array of objects up to 1000 rows, 40 columns, and 8000 cells. Short rows are padded and repeated headers get a suffix.',
  tags: [
    'csv',
    'pivot table',
    'group by',
    'aggregate',
    'sum by group',
    'count by category',
    'how to group csv data',
    'spreadsheet',
  ],
  sources: [
    RFC4180,
    {
      title: 'pandas user guide: Group by: split-apply-combine',
      url: 'https://pandas.pydata.org/docs/user_guide/groupby.html',
    },
  ],
  chart: { type: 'bar', table: 'bars', x: 'group', y: ['value'] },
  inputs: {
    table: tableInput(),
    groupBy: f.text({
      label: 'Group by',
      default: '',
      maxLength: 500,
      help: 'Column names separated by commas. Leave blank to summarize the whole table.',
    }),
    aggregate: f.choice({ label: 'Measure', options: AGGS, default: 'count' }),
    column: f.text({
      label: 'Column to measure',
      default: '',
      maxLength: 100,
      help: 'Optional for count, where it counts only filled cells.',
    }),
    filter: f.text({ label: 'Only rows where', default: '', maxLength: 1000, help: FILTER_HELP }),
    pivot: f.text({
      label: 'Spread across columns by',
      default: '',
      maxLength: 100,
      help: 'Optional. Turns each value of this column into its own column, as in a pivot table.',
    }),
    more: f.table({
      label: 'More measures',
      advanced: true,
      default: [],
      max: 8,
      columns: {
        aggregate: f.choice({ label: 'Measure', options: AGGS, default: 'count' }),
        column: f.text({ label: 'Column', default: '', maxLength: 100 }),
      },
    }),
    sort: f.choice({
      label: 'Order of groups',
      advanced: true,
      default: 'group',
      options: {
        group: 'By group, ascending',
        largest: 'Largest first',
        smallest: 'Smallest first',
        seen: 'As they appear',
      },
    }),
  },
  outputs: {
    overall: f.optional(
      f.number({
        label: 'Overall count',
        help: 'The first measure over all rows that pass the filter.',
        follows: {
          aggregate: {
            sum: { label: 'Overall sum' },
            mean: { label: 'Overall mean' },
            median: { label: 'Overall median' },
            min: { label: 'Overall minimum' },
            max: { label: 'Overall maximum' },
            distinct: { label: 'Overall distinct count' },
          },
        },
      }),
    ),
    groups: f.integer({ label: 'Groups' }),
    rowsUsed: f.integer({ label: 'Rows used' }),
    notes: notesOutput(),
    result: gridOutput('Summary'),
    bars: f.hidden(
      f.table({
        label: 'Chart data',
        columns: { group: f.text({ label: 'Group' }), value: f.number({ label: 'Value' }) },
      }),
    ),
  },
  compute: ({ table, groupBy, aggregate: agg, column, filter, pivot, more, sort }) => {
    const t = loadTable(table, 'table');
    const { columns, notes } = t;
    const by = columnList(columns, groupBy, 'groupBy');
    check(by.length <= 5, 'Group by at most five columns.', 'groupBy');
    const across = pivot.trim() ? columnNamed(columns, pivot, 'pivot') : -1;
    check(!by.includes(across), 'That column is already used for grouping.', 'pivot');
    check(
      across < 0 || !more.length,
      'A pivot shows one measure. Remove the extra measures or the pivot.',
      'more',
    );
    const rows = filter.trim()
      ? t.rows.filter(compileFilter(filter, columns, t.rows, 'filter'))
      : t.rows;

    const measure = (a: Agg, name: string, field: string): Measure => {
      if (!name.trim()) {
        check(a === 'count', `Name the column to use for ${AGGS[a].toLowerCase()}.`, field);
        return { agg: a, col: -1, name: 'count' };
      }
      const col = columnNamed(columns, name, field);
      if (a !== 'count' && a !== 'distinct') {
        const range = a === 'min' || a === 'max';
        let kind = '';
        for (const r of rows) {
          const c = r[col];
          if (c === null) continue;
          const k = typeof c;
          if (k === 'boolean' || (!range && k !== 'number'))
            refuse(
              `Column "${columns[col]}" needs numbers, but it holds "${clip(String(c))}".`,
              field,
            );
          if (kind && k !== kind)
            refuse(`Column "${columns[col]}" mixes numbers and text, so it has no ${a}.`, field);
          kind = k;
        }
      }
      return { agg: a, col, name: `${a}_${columns[col]}`.slice(0, MAX.name) };
    };
    const ms = [
      measure(agg, column, 'column'),
      ...more.map((m) => measure(m.aggregate, m.column, 'more')),
    ];

    const groups = new Map<string, Cell[][]>();
    if (!by.length) groups.set('', rows);
    else
      for (const r of rows) {
        const k = keyOf(r, by);
        const g = groups.get(k);
        if (g) g.push(r);
        else groups.set(k, [r]);
      }
    const list = [...groups.values()].map((g) => ({
      keys: by.map((j) => g[0][j]),
      rows: g,
      value: aggregate(ms[0], g),
    }));
    if (sort === 'group')
      list.sort((a, b) => {
        for (let i = 0; i < by.length; i++) {
          const d = order(a.keys[i], b.keys[i]);
          if (d) return d;
        }
        return 0;
      });
    else if (sort !== 'seen') list.sort((a, b) => order(a.value, b.value, sort === 'largest'));

    const head = by.map((j) => columns[j]);
    const taken = new Set(head.map((h) => h.toLowerCase()));
    let out: Cell[][];
    if (across >= 0) {
      const seen = new Map<string, Cell>();
      for (const r of rows) seen.set(keyOf(r, [across]), r[across]);
      const spread = [...seen.entries()].sort((a, b) => order(a[1], b[1]));
      check(
        head.length + spread.length <= 60,
        `"${columns[across]}" has ${spread.length} distinct values, too many to spread across columns. The limit is 60 columns in all.`,
        'pivot',
      );
      check(
        list.length * (head.length + spread.length) <= 10000,
        'The pivot would have more than 10,000 cells.',
        'pivot',
      );
      for (const [, v] of spread) head.push(freeName(clip(label(v).trim(), MAX.name), taken));
      out = list.map((g) => {
        const cells = new Map<string, Cell[][]>();
        for (const r of g.rows) {
          const k = keyOf(r, [across]);
          const c = cells.get(k);
          if (c) c.push(r);
          else cells.set(k, [r]);
        }
        return [...g.keys, ...spread.map(([k]) => aggregate(ms[0], cells.get(k) ?? []))];
      });
      if (!head.length) out = [];
    } else {
      for (const m of ms) head.push(freeName(m.name, taken));
      out = list.map((g) => [...g.keys, g.value, ...ms.slice(1).map((m) => aggregate(m, g.rows))]);
    }
    const all = aggregate(ms[0], rows);
    const bars =
      by.length && across < 0 && list.length >= 2 && list.length <= 30
        ? list
            .filter((g) => typeof g.value === 'number')
            .map((g) => ({
              group: clip(g.keys.map(label).join(', '), 60),
              value: g.value as number,
            }))
        : [];
    return {
      overall: typeof all === 'number' ? all : null,
      groups: list.length,
      rowsUsed: rows.length,
      notes: notesText(notes),
      result: toGrid(head, out),
      bars,
    };
  },
  checks: {
    'One row per group': (o, i) =>
      o.result.rows.length === o.groups || (i.pivot.trim() !== '' && o.rowsUsed === 0),
  },
  probes: [
    {
      table: `g,a\n${Array.from({ length: 1000 }, (_, i) => `x,${i}`).join('\n')}`,
      groupBy: 'g',
      aggregate: 'distinct',
      column: 'a',
      more: Array.from({ length: 8 }, () => ({ aggregate: 'distinct' as const, column: 'a' })),
    },
    {
      table: `g,h,v\n${Array.from({ length: 1000 }, (_, i) => `g${i % 200},h${i % 40},${i}.5`).join('\n')}`,
      groupBy: 'g',
      pivot: 'h',
      aggregate: 'median',
      column: 'v',
    },
    {
      table: `g,v\n${Array.from({ length: 1000 }, (_, i) => `g${i},${i}.5`).join('\n')}`,
      groupBy: 'g',
      aggregate: 'median',
      column: 'v',
      more: [
        { aggregate: 'mean', column: 'v' },
        { aggregate: 'distinct', column: 'v' },
        { aggregate: 'max', column: 'g' },
      ],
    },
  ],
  examples: [
    {
      title: 'Revenue by region',
      inputs: { table: sales, groupBy: 'region', aggregate: 'sum', column: 'revenue' },
      outputs: {
        overall: 312,
        groups: 3,
        result: {
          columns: ['region', 'sum_revenue'],
          rows: [
            ['East', 112],
            ['North', 112],
            ['South', 88],
          ],
        },
      },
    },
    {
      title: 'Pivot of units by region and product',
      inputs: {
        table: sales,
        groupBy: 'region',
        pivot: 'product',
        aggregate: 'sum',
        column: 'units',
        sort: 'largest',
      },
      outputs: {
        overall: 57,
        result: {
          columns: ['region', 'Coffee', 'Tea'],
          rows: [
            ['North', 5, 18],
            ['East', 9, 10],
            ['South', 7, 8],
          ],
        },
      },
    },
    {
      title: 'Filtered count over two columns',
      inputs: {
        table: sales,
        groupBy: 'region, product',
        filter: 'product = Tea and units >= 8',
      },
      outputs: { overall: 3, groups: 3, rowsUsed: 3 },
    },
    {
      title: 'Several measures of JSON rows',
      inputs: {
        table:
          '[{"team":"Red","score":12},{"team":"Blue","score":9},{"team":"Red","score":15},{"team":"Blue","score":null},{"team":"Red","score":21}]',
        groupBy: 'team',
        aggregate: 'median',
        column: 'score',
        more: [
          { aggregate: 'mean', column: 'score' },
          { aggregate: 'count', column: 'score' },
        ],
      },
      outputs: {
        overall: 13.5,
        result: {
          columns: ['team', 'median_score', 'mean_score', 'count_score'],
          rows: [
            ['Blue', 9, 9, 1],
            ['Red', 15, 16, 3],
          ],
        },
      },
    },
    {
      title: 'Latest order per customer',
      inputs: {
        table: 'customer\tdate\nAna\t2026-03-04\nBen\t2026-02-11\nAna\t2026-05-20',
        groupBy: 'customer',
        aggregate: 'max',
        column: 'date',
      },
      outputs: {
        groups: 2,
        result: {
          rows: [
            ['Ana', '2026-05-20'],
            ['Ben', '2026-02-11'],
          ],
        },
      },
    },
  ],
  refusals: [
    { inputs: { table: sales, aggregate: 'sum', column: 'region' }, message: 'needs numbers' },
    { inputs: { table: sales, groupBy: 'country' }, message: 'No column' },
  ],
});
