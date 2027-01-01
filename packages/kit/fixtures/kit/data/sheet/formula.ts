import { check, defineFormula, f, type JsonObject, sum } from 'formulast';
import { gridCsv } from 'formulast/lib/csv';
import { calc } from 'formulast/lib/expr';

export default defineFormula({
  title: 'Sheet totals',
  summary: 'Totals the number columns of a sheet and applies an expression.',
  about: 'A fixture for tests. It totals grid columns, reads JSON, and counts lines of text.',
  tags: ['sheet', 'totals'],
  inputs: {
    sheet: f.grid({ label: 'Sheet', min: 1, max: 500 }),
    weights: f.grid({
      label: 'Weights',
      of: f.number({ label: 'Weight', min: 0, max: 100 }),
      square: true,
      labels: true,
      maxColumns: 6,
      default: {
        columns: ['A', 'B'],
        labels: ['A', 'B'],
        rows: [
          [1, 2],
          [3, 4],
        ],
      },
    }),
    rule: f.text({ label: 'Rule', default: 'total * 2', maxLength: 200 }),
    extra: f.json({ label: 'Extra', shape: 'object', default: { source: 'fixture' } }),
    notes: f.bulk({ label: 'Notes', default: 'one\ntwo' }),
  },
  outputs: {
    result: f.number({ label: 'Result' }),
    lines: f.integer({ label: 'Lines' }),
    totals: f.grid({ label: 'Totals' }),
    report: f.json({ label: 'Report', shape: 'object' }),
    csv: f.code({ label: 'CSV', syntax: 'csv' }),
    picture: f.code({ label: 'Picture', syntax: 'svg' }),
    trace: f.hidden(f.json({ label: 'Trace' })),
  },
  compute: ({ sheet, weights, rule, extra, notes }) => {
    const totals = sheet.columns.map((_, j) =>
      sum(sheet.rows.map((r) => (typeof r[j] === 'number' ? (r[j] as number) : 0))),
    );
    const total = sum(totals);
    check(
      Number.isFinite(total) && Math.abs(total) < 1e100,
      'Those numbers are too large.',
      'sheet',
    );
    const result = calc(rule, { total }, { field: 'rule' });
    const out = { columns: sheet.columns, rows: [totals] };
    const report: JsonObject = { ...extra, weight: sum(weights.rows.flat()), total };
    return {
      result,
      lines: notes.split('\n').filter(Boolean).length,
      totals: out,
      report,
      csv: gridCsv(out),
      picture: `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60" viewBox="0 0 240 60"><rect width="${20 + (Math.abs(result) % 220)}" height="60" fill="#2340c8"/><script>alert(1)</script></svg>`,
      trace: [sheet.rows.length],
    };
  },
  probes: [{ rule: '((((total))))' }],
  examples: [
    {
      title: 'Sales',
      inputs: {
        sheet: {
          columns: ['Region', 'Q1', 'Q2'],
          rows: [
            ['North', 10, 20],
            ['South', 5, 15],
          ],
        },
      },
      outputs: { result: 100, lines: 2, totals: { rows: [[0, 15, 35]] } },
    },
    {
      title: 'Single cell',
      inputs: { sheet: { columns: ['n'], rows: [[4]] }, rule: 'total + 1', notes: '' },
      outputs: { result: 5, lines: 0, report: { total: 4 } },
    },
  ],
});
