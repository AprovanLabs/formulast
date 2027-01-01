// Delimited text and the grids it fills.
import type { Grid, Scalar } from '../core/fields';
import { refuse } from '../core/formula';

export type Cell = Scalar | null;

/** The delimiter that splits the first line most: tab, comma, semicolon, or bar. */
export function sniff(text: string): string {
  const line = text
    .slice(0, 4000)
    .split(/\r?\n/)[0]
    .replace(/"[^"]*"/g, '');
  let best = ',';
  let most = 0;
  for (const d of ['\t', ',', ';', '|']) {
    const n = line.split(d).length - 1;
    if (n > most) [best, most] = [d, n];
  }
  return best;
}

/** Rows of cells from CSV or TSV, with quoted fields. Blank lines are skipped. */
export function parseCsv(text: string, delimiter = sniff(text), field?: string): string[][] {
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  const n = t.length;
  const end = () => {
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };
  while (i < n) {
    let cell = '';
    if (t[i] === '"') {
      i++;
      for (;;) {
        const q = t.indexOf('"', i);
        if (q < 0) refuse(`A quoted cell in row ${rows.length + 1} never closes.`, field);
        cell += t.slice(i, q);
        if (t[q + 1] === '"') {
          cell += '"';
          i = q + 2;
        } else {
          i = q + 1;
          break;
        }
      }
    }
    let j = i;
    while (j < n && t[j] !== delimiter && t[j] !== '\n' && t[j] !== '\r') j++;
    row.push(cell + t.slice(i, j));
    if (t[j] === delimiter) {
      i = j + 1;
      if (i === n) {
        row.push('');
        end();
      }
      continue;
    }
    end();
    i = t[j] === '\r' && t[j + 1] === '\n' ? j + 2 : j + 1;
  }
  return rows;
}

/** CSV text. Cells holding the delimiter, quotes, or line breaks are quoted. */
export function writeCsv(rows: readonly (readonly Cell[])[], delimiter = ','): string {
  const cell = (c: Cell) => {
    if (c === null || c === undefined) return '';
    const s = String(c);
    return s.includes(delimiter) || /["\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(delimiter)).join('\n');
}

/** A cell's value: empty is null, plain numbers and true/false are typed, the rest is text. */
export function readCell(text: string): Cell {
  const t = text.trim();
  if (t === '') return null;
  if (/^[-+]?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$|^[-+]?\.\d+$/.test(t)) {
    const x = Number(t);
    if (Number.isFinite(x) && (Math.abs(x) < 1e15 || /[eE]/.test(t))) return x;
  }
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  return text;
}

/** A grid from CSV whose first row names the columns. Short rows are padded with null. */
export function csvGrid(text: string, o: { delimiter?: string; field?: string } = {}): Grid {
  const [head, ...body] = parseCsv(text, o.delimiter, o.field);
  if (!head) refuse('Enter a table with a header row.', o.field);
  const width = body.reduce((w, r) => Math.max(w, r.length), head.length);
  const columns = Array.from({ length: width }, (_, i) => head[i]?.trim() || `Column ${i + 1}`);
  return {
    columns,
    rows: body.map((r) => columns.map((_, i) => (i < r.length ? readCell(r[i]) : null))),
  };
}

/** A grid as CSV with a header row. */
export function gridCsv(g: Grid<Cell>, delimiter = ','): string {
  return writeCsv(
    g.labels
      ? [['', ...g.columns], ...g.rows.map((r, i) => [g.labels![i], ...r])]
      : [g.columns, ...g.rows],
    delimiter,
  );
}

/** The index of a column by name, ignoring case and outer spaces. Refuses when absent. */
export function columnIndex(g: Grid<Cell>, name: string, field?: string): number {
  const want = name.trim().toLowerCase();
  const i = g.columns.findIndex((c) => c.trim().toLowerCase() === want);
  if (i < 0)
    refuse(
      `No column "${name.trim().slice(0, 40)}". Columns are: ${g.columns.slice(0, 12).join(', ')}.`,
      field,
    );
  return i;
}

/** The numbers in one column, skipping empty cells. Refuses text. */
export function numbersIn(g: Grid<Cell>, i: number, field?: string): number[] {
  const out: number[] = [];
  g.rows.forEach((r, n) => {
    const c = r[i];
    if (typeof c === 'number') out.push(c);
    else if (c !== null && c !== '')
      refuse(
        `Column "${g.columns[i]}" needs numbers, but row ${n + 1} has "${String(c).slice(0, 30)}".`,
        field,
      );
  });
  return out;
}

/** Each row as a record keyed by column name. */
export const records = (g: Grid<Cell>): Record<string, Cell>[] =>
  g.rows.map((r) => Object.fromEntries(g.columns.map((c, i) => [c, r[i]])));

/** A grid from records, with columns in order of first appearance. */
export function gridOf(rows: readonly Record<string, Cell | undefined>[]): Grid {
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const r of rows)
    for (const k of Object.keys(r))
      if (!seen.has(k)) {
        seen.add(k);
        columns.push(k);
      }
  return {
    columns,
    rows: rows.map((r) => columns.map((c) => (Object.hasOwn(r, c) ? (r[c] ?? null) : null))),
  };
}

/** A grid around a matrix, with columns named 1, 2, 3… */
export const matrix = <C extends Cell>(rows: C[][], columns?: string[]): Grid<C> => ({
  columns: columns ?? (rows[0] ?? []).map((_, i) => String(i + 1)),
  rows,
});
