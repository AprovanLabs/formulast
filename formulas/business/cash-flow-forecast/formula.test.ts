import { parseCsv } from 'formulast/lib/csv';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { cash: 1000, start: '2027-01-04' };
const item = (repeats: string, date: string, name = 'X', amount = 10) => ({
  name,
  amount,
  repeats,
  date,
});
const hits = (o: any) => o.periods.filter((p: any) => p.inflow).map((p: any) => p.begins);

it('places flows in the right week and ignores those outside', () => {
  const o = run(formula, {
    ...base,
    inflows: [
      item('once', '2027-01-03', 'before'),
      item('once', '2027-01-10', 'edge'),
      item('once', '2027-04-04', 'last'),
      item('once', '2027-04-05', 'after'),
    ],
  });
  expect(hits(o)).toEqual(['2027-01-04', '2027-03-29']);
  expect(o.grid.columns).toHaveLength(14);
  expect(o.grid.rows[o.grid.rows.length - 1][13]).toBe(1020);
});

it('rolls repeating flows forward from the past', () => {
  const m = { ...base, start: '2027-01-01', horizon: 'months' };
  expect(hits(run(formula, { ...m, inflows: [item('quarterly', '2025-02-15')] }))).toEqual([
    '2027-02-01',
    '2027-05-01',
    '2027-08-01',
    '2027-11-01',
  ]);
  expect(hits(run(formula, { ...m, inflows: [item('yearly', '2020-02-29')] }))).toEqual([
    '2027-02-01',
  ]);
  expect(run(formula, { ...m, inflows: [item('weekly', '2026-12-28')] }).totalIn).toBe(520);
  expect(run(formula, { ...m, inflows: [item('monthly', '2026-01-31')] }).totalIn).toBe(120);
});

it('does not grow one-off flows', () => {
  const o = run(formula, {
    ...base,
    horizon: 'months',
    inflowGrowth: 10,
    inflows: [item('once', '2027-06-10'), item('monthly', '2027-01-04', 'Y', 100)],
  });
  expect(o.periods[1].inflow).toBe(110);
  expect(o.periods[5].inflow).toBe(171.05);
});

it('reports immediate shortfall', () => {
  const o = run(formula, { ...base, outflows: [item('once', '2027-01-05', 'X', 2000)] });
  expect(o.runway).toBe(0);
  expect(o.gap).toBe(1000);
});

it('exports CSV that matches the grid', () => {
  const o = run(formula, {
    ...base,
    inflows: [item('once', '2027-01-05', '=SUM(A1), "x"')],
    outflows: [item('weekly', '2027-01-05', '__proto__')],
  });
  const rows = parseCsv(o.csv, ',');
  expect(rows[0][1]).toBe('2027-01-04');
  expect(rows[2][0]).toBe(`'=SUM(A1), "x"`);
  expect(Number(rows[rows.length - 1][14])).toBe(o.closing);
  expect(rows[4][1]).toBe('-10');
});

it('refuses duplicates and empty forecasts', () => {
  const a = item('once', '2027-01-05');
  expect(refusal(formula, { ...base, inflows: [a], outflows: [a] })).toContain('twice');
  expect(refusal(formula, base)).toContain('at least one');
  expect(refusal(formula, { ...base, start: '9999-01-01', inflows: [a] })).toContain('2199');
});
