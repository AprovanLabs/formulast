import { defineFormula, f } from 'formulast';
import {
  gridOutput,
  loadTable,
  notesOutput,
  notesText,
  RFC4180,
  tableInput,
  toGrid,
} from '../_shared/w1-table-load';
import { transform } from './steps';

const staff = `name,dept,salary,start
  ana silva ,Sales,52000,2021-03-15
ben olsen,Support,47000,2019-11-02
chen wu,Sales,61000,2018-06-20
dev rao,Support,,2023-01-09
ben olsen,Support,47000,2019-11-02`;

export default defineFormula({
  title: 'Table transform',
  summary: 'Cleans and reshapes a CSV or JSON table with a short list of steps, one per line.',
  about:
    'Runs up to 30 steps in order: select, drop, rename, filter, sort, dedupe, split, fill, limit, unpivot, derive, trim, lower, upper, and title. Lines starting with # are comments. Quote names or values that hold commas or keywords. Filters are case-sensitive and empty cells match only "is empty". Sorting puts numbers before text and empty cells last. Dedupe keeps the first row. Split adds columns and leaves any remainder in the last named one. Derive does arithmetic on number columns; an empty input or a result such as division by zero leaves the cell empty. Dedupe, trim, and case steps cover every column when none is named. Reads CSV, TSV, or a JSON array of objects up to 1000 rows, 40 columns, and 8000 cells.',
  tags: [
    'csv',
    'clean csv',
    'data wrangling',
    'unpivot',
    'remove duplicates',
    'split column',
    'how to transform csv data',
    'etl',
  ],
  equation: [
    'select a, b            keep these columns in this order',
    'drop a, b              remove columns',
    'rename a to x, b to y  rename columns',
    'filter a > 5 and b in (x, y)',
    '  = != < <= > >= contains, not contains, starts with,',
    '  ends with, in, not in, is empty, is not empty, and, or',
    'sort a, b desc         sort rows',
    'dedupe a, b            drop repeated rows',
    'split a by "-" into x, y',
    'fill a, b with 0       replace empty cells',
    'limit 10 offset 20     keep a slice of rows',
    'unpivot a, b as name, value',
    'derive c = round(a * "unit b", 2)',
    'trim a | lower a | upper a | title a',
  ].join('\n'),
  sources: [RFC4180],
  inputs: {
    table: tableInput(),
    steps: f.code({
      label: 'Steps',
      maxLength: 3000,
      help: 'One per line: select, drop, rename a to b, filter a > 5, sort a desc, dedupe, split a by "-" into x, y, fill a with 0, limit 10, unpivot a, b, derive c = a * 2, trim, lower, upper, title.',
    }),
  },
  outputs: {
    rowCount: f.integer({ label: 'Rows in result' }),
    columnCount: f.integer({ label: 'Columns in result' }),
    rowsBefore: f.integer({ label: 'Rows at the start' }),
    notes: notesOutput(),
    result: gridOutput('Transformed table'),
    log: f.table({
      label: 'After each step',
      columns: {
        line: f.integer({ label: 'Line' }),
        step: f.text({ label: 'Step' }),
        rows: f.integer({ label: 'Rows' }),
        columns: f.integer({ label: 'Columns' }),
      },
    }),
  },
  compute: ({ table, steps }) => {
    const src = loadTable(table, 'table');
    const { t, log } = transform({ columns: src.columns, rows: src.rows }, steps, src.notes);
    return {
      rowCount: t.rows.length,
      columnCount: t.columns.length,
      rowsBefore: src.rows.length,
      notes: notesText(src.notes),
      result: toGrid(t.columns, t.rows, 100000),
      log,
    };
  },
  checks: {
    'Log ends at the result': (o) =>
      o.log[o.log.length - 1].rows === o.rowCount && o.result.rows.length === o.rowCount,
  },
  probes: [
    {
      table: `a,b,c\n${Array.from({ length: 1000 }, (_, i) => `${i},w ${i % 50},${i % 7}`).join('\n')}`,
      steps:
        'derive d = round(a * c / 3, 2)\nderive e = if(c > 2, d, a)\nsort d desc, b\nsplit b by " "\nupper b\ndedupe\nfilter a > 10 and b contains W',
    },
    {
      table: `a,b,c\n${Array.from({ length: 1000 }, (_, i) => `${i},w${i % 50},${i % 7}`).join('\n')}`,
      steps: 'sort b, a desc\n'.repeat(5),
    },
  ],
  examples: [
    {
      title: 'Tidy a staff list',
      inputs: {
        table: staff,
        steps:
          '# clean up\ntrim\ndedupe\ntitle name\nfill salary with 45000\nderive monthly = round(salary / 12, 2)\nsort salary desc\nselect name, dept, monthly',
      },
      outputs: {
        rowCount: 4,
        rowsBefore: 5,
        result: {
          columns: ['name', 'dept', 'monthly'],
          rows: [
            ['Chen Wu', 'Sales', 5083.33],
            ['Ana Silva', 'Sales', 4333.33],
            ['Ben Olsen', 'Support', 3916.67],
            ['Dev Rao', 'Support', 3750],
          ],
        },
      },
    },
    {
      title: 'Split codes and filter',
      inputs: {
        table: 'sku,stock,note\nTSH-RED-M,14,x\nTSH-BLU-L,3,y\nHAT-RED-S,22,z\nMUG-WHT-OS,8,w',
        steps:
          'split sku by - into kind, color, size\nfilter stock >= 8 and kind in (TSH, MUG)\ndrop sku, note\nrename stock to units\nlower color\nlimit 5',
      },
      outputs: {
        result: {
          columns: ['units', 'kind', 'color', 'size'],
          rows: [
            [14, 'TSH', 'red', 'M'],
            [8, 'MUG', 'wht', 'OS'],
          ],
        },
      },
    },
    {
      title: 'Unpivot monthly sales',
      inputs: {
        table: '[{"store":"East","jan":120,"feb":135},{"store":"West","jan":90,"feb":110}]',
        steps: 'unpivot jan, feb as month, sales\nupper month',
      },
      outputs: {
        rowCount: 4,
        result: {
          columns: ['store', 'month', 'sales'],
          rows: [
            ['East', 'JAN', 120],
            ['East', 'FEB', 135],
            ['West', 'JAN', 90],
            ['West', 'FEB', 110],
          ],
        },
      },
    },
  ],
  refusals: [
    {
      inputs: { table: staff, steps: 'trim\nsort wage' },
      message: 'Line 2 (sort): No column "wage"',
    },
    { inputs: { table: staff, steps: 'explode name' }, message: 'unknown step' },
  ],
});
