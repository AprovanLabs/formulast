// How the form changes its values. Kept apart from React so it can be tested alone.
import { readDuration, readTime, writeDateTime, writeDuration, writeTime } from '../core/clock';
import { readDay, writeDay } from '../core/dates';
import { problem, resolved, withDefaults } from '../core/evaluate';
import {
  applies,
  dependsOn,
  type Grid,
  holdsNull,
  inOrder,
  LIMITS,
  maxColumns,
  maxItems,
  type Row,
  resolve,
  type Scalar,
  type Spec,
  type Value,
  type Values,
} from '../core/fields';
import { currencySign } from '../core/format';
import type { Solve } from '../core/formula';
import { parseTime } from '../lib/clock';
import { parseCsv, readCell } from '../lib/csv';

/** What a person typed, read as a number. Accepts 1,200 and $5 and 6%. */
export function readNumber(text: string): number {
  const t = text
    .trim()
    .replace(/[,$%\s_]/g, '')
    .replace(/^−/, '-');
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? Number(t) : NaN;
}

const GROUPED = /^[-−+]?\$?\d{1,3}(,\d{3})+(\.\d+)?%?$/;

/**
 * Numbers typed as a list. Commas separate them, unless the list is also split another way
 * ("1,200; 3,400" or "1,200, 3,400") and every bare comma groups thousands.
 */
export function readNumbers(text: string): number[] {
  const cut = (t: string, by: RegExp) => t.split(by).filter(Boolean);
  const outer = /[;\s]+|,\s+|,$/g;
  const parts = cut(text.trim(), outer).map((p) => p.replace(/,$/, ''));
  const inner = parts.filter((p) => p.includes(','));
  const grouped = parts.length > 1 && inner.length > 0 && inner.every((p) => GROUPED.test(p));
  return (grouped ? parts : cut(text, /[\s,;]+/)).map(readNumber);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export interface Form {
  inputs: Record<string, Spec>;
  examples: { inputs: Partial<Values> }[];
  solve?: Solve;
}

/** A value for an input that just appeared empty, from an example that uses it. */
function seed(form: Form, k: string, now: Values): Value | undefined {
  const s = form.inputs[k];
  const deps = dependsOn(s);
  const runs = form.examples
    .map((e) => withDefaults(form.inputs, e.inputs))
    .filter((r) => applies(s, r) && r[k] !== null);
  const near = runs.find((r) => deps.every((d) => r[d] === now[d]));
  return (near ?? (s.follows ? undefined : runs[0]))?.[k];
}

/**
 * The form as it stands: each field resolved, and the names of those that apply. A hidden
 * field keeps its value here but counts as its default for fields that depend on it.
 */
export function formOf(inputs: Record<string, Spec>, values: Values) {
  if (!Object.keys(inputs).some((k) => dependsOn(inputs[k]).length))
    return { specs: inputs, keys: Object.keys(inputs) };
  const now = withDefaults(inputs, values);
  return {
    specs: resolved({ inputs, outputs: {} }, now).inputs,
    keys: Object.keys(inputs).filter((k) => applies(inputs[k], now)),
  };
}

/**
 * The values after a person sets one. Fields that follow it move to their new defaults, and
 * filling one too many of a `solve` group clears the one touched longest ago.
 */
export function edit(form: Form, old: Values, k: string, v: Value, touched: string[] = []): Values {
  const next: Values = { ...old, [k]: v };
  const group = form.solve;
  if (group?.inputs.includes(k) && old[k] === null && v !== null) {
    const others = group.inputs.filter(
      (o) => o !== k && next[o] !== null && applies(form.inputs[o], next),
    );
    if (others.length >= group.count) {
      const age = (o: string) => touched.indexOf(o);
      // Among untouched fields the last one goes.
      const drop = others.reduce((a, b) => (age(b) <= age(a) ? b : a));
      next[drop] = null;
    }
  }
  for (const d of inOrder(form.inputs)) {
    const s: Spec = form.inputs[d];
    if (d === k || !dependsOn(s).some((c) => !same(old[c], next[c]))) continue;
    const [was, is] = [resolve(s, old), resolve(s, next)];
    if (is.default !== undefined && !same(was.default, is.default)) {
      if (same(next[d], was.default) || problem(is, next[d])) next[d] = is.default;
    }
    if (s.when && !applies(s, old) && applies(s, next) && next[d] === null && !holdsNull(s)) {
      if (group?.inputs.includes(d)) continue;
      const v0 = seed(form, d, next);
      if (v0 !== undefined) next[d] = v0;
    }
  }
  return next;
}

export const BARE: Record<string, number> = { s: 1, min: 60, h: 3600, d: 86400 };

/** A number typed into one field, in the form that field uses. */
export function readFor(s: Spec, text: string): number {
  if (s.format === 'duration') return readDuration(text, BARE[s.unit ?? 'min']) ?? NaN;
  if (s.currency) {
    const sign = currencySign(s).trim();
    return readNumber(text.replace(sign, '').replace(new RegExp(s.currency, 'i'), ''));
  }
  return readNumber(text);
}

/** A number as it sits in its field. */
export function writeFor(s: Spec, v: unknown): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  if (s.format !== 'duration') return String(v);
  const t = writeDuration(v as number);
  return readDuration(t) === v ? t : `${v} s`;
}

/** The value of an empty cell. */
export const blank = (s: Spec): Scalar | null =>
  s.default !== undefined
    ? (s.default as Scalar)
    : s.optional
      ? null
      : s.kind === 'number'
        ? Math.min(s.max ?? 0, Math.max(s.min ?? 0, 0))
        : s.kind === 'boolean'
          ? false
          : s.kind === 'choice'
            ? Object.keys(s.options!)[0]
            : s.kind === 'date'
              ? '2027-01-01'
              : s.kind === 'time'
                ? '09:00'
                : s.kind === 'datetime'
                  ? '2027-01-01T09:00'
                  : s.kind === 'zone'
                    ? 'UTC'
                    : '';

/** One typed or pasted cell. `of` fixes its type; without it the text decides. */
export function cellFrom(of: Spec | undefined, text: string): Scalar | null {
  if (!of) return readCell(text);
  const t = text.trim();
  if (t === '')
    return of.optional ? null : of.kind === 'text' ? '' : of.kind === 'number' ? NaN : '';
  switch (of.kind) {
    case 'number':
      return readFor(of, t);
    case 'boolean':
      return /^(true|yes|y|1|x|on)$/i.test(t);
    case 'choice': {
      const low = t.toLowerCase();
      const hit = Object.entries(of.options!).find(
        ([k, v]) => k.toLowerCase() === low || v.toLowerCase() === low,
      );
      return hit ? hit[0] : t;
    }
    case 'date': {
      const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
      const d = us ? writeDay({ year: +us[3], month: +us[1], day: +us[2] }) : t;
      return readDay(d) ? d : t;
    }
    case 'time': {
      const s = readTime(t) ?? parseTime(t);
      return s === null ? t : writeTime(s);
    }
    case 'datetime': {
      const m = /^(\S+)[T ](.+)$/.exec(t);
      if (!m) return t;
      return `${cellFrom({ kind: 'date', label: '' }, m[1])}T${cellFrom({ kind: 'time', label: '' }, m[2])}`;
    }
    default:
      return text;
  }
}

/** A cell as it sits in its field. */
export const cellDraft = (of: Spec | undefined, c: Scalar | null | undefined) =>
  of?.kind === 'number' ? writeFor(of, c) : c === null || c === undefined ? '' : String(c);

/** Cells from pasted text. Text without tabs splits on commas only when `csv` is set. */
export function pasted(text: string, csv = false): string[][] {
  const t = text.slice(0, LIMITS.gridFile);
  const by = t.includes('\t') ? '\t' : csv ? undefined : '\t';
  try {
    return parseCsv(t, by);
  } catch {
    return t
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => l.split(by ?? ','));
  }
}

/** Hears why pasted cells don't fit. */
export type Over = (why: string) => void;

const count = (n: number, what: string) =>
  `${n.toLocaleString('en-US')} ${what}${n === 1 ? '' : 's'}`;
const overRows = (n: number, most: number) =>
  `That needs ${count(n, 'row')}, and there is room for ${most.toLocaleString('en-US')}.`;
const overCols = (n: number, most: number) =>
  `That needs ${count(n, 'column')}, and there is room for ${most}.`;

/** Why pasted text is too long to read, if it is. */
export const tooLong = (text: string) =>
  text.length > LIMITS.gridFile
    ? `That is longer than ${LIMITS.gridFile.toLocaleString('en-US')} characters.`
    : undefined;

/** Runs a paste and returns its result, or why it doesn't fit. */
export function fitting<T>(
  text: string,
  make: (over: Over) => T,
): { value: T; error?: undefined } | { error: string } {
  let error = tooLong(text);
  if (error) return { error };
  const value = make((why) => {
    error ??= why;
  });
  return error ? { error } : { value };
}

/** Whether pasted text holds more than one cell. */
export const isSpread = (text: string) => /[\t\n]/.test(text.replace(/\r?\n$/, ''));

const named = (t: string) =>
  t
    .trim()
    .toLowerCase()
    .replace(/\s*\(.*\)$/, '');

/**
 * A table after pasting cells at row `i`, column `j`. A matching header row is skipped.
 * Rows past the limit are left out and `over` hears about them.
 */
export function pasteTable(
  s: Spec,
  rows: Row[],
  cells: string[][],
  i: number,
  j: number,
  over?: Over,
): Row[] {
  const cols = Object.entries(s.columns!);
  const head =
    cells.length > 1 &&
    cells[0].every((c, k) => {
      const col = cols[j + k];
      return !col || named(c) === named(col[1].label) || named(c) === col[0].toLowerCase();
    });
  const body = head ? cells.slice(1) : cells;
  if (i + body.length > maxItems(s)) over?.(overRows(i + body.length, maxItems(s)));
  const out = rows.slice();
  const empty = Object.fromEntries(cols.map(([k, c]) => [k, blank(c)]));
  for (let r = 0; r < body.length && i + r < maxItems(s); r++) {
    const row = { ...(out[i + r] ?? empty) };
    body[r].forEach((c, k) => {
      const col = cols[j + k];
      if (col) row[col[0]] = cellFrom(col[1], c);
    });
    out[i + r] = row;
  }
  return out;
}

export const blankCell = (s: Spec) => (s.of ? blank(s.of) : null);

/** A grid resized, keeping what fits. */
export function resizeGrid(s: Spec, g: Grid, rows: number, cols: number): Grid {
  const fill = <T>(xs: T[], n: number, make: (i: number) => T) =>
    Array.from({ length: n }, (_, i) => (i < xs.length ? xs[i] : make(i)));
  return {
    columns: fill(g.columns, cols, (j) => (s.of ? String(j + 1) : `Column ${j + 1}`)),
    rows: fill(g.rows, rows, () => []).map((r) => fill(r, cols, () => blankCell(s))),
    ...(s.labels ? { labels: fill(g.labels ?? [], rows, (i) => String(i + 1)) } : {}),
  };
}

/** The most rows and columns a grid holds. */
export function gridRoom(s: Spec) {
  const cols = s.square ? Math.min(maxColumns(s), maxItems(s)) : maxColumns(s);
  return {
    cols,
    rows: (w: number) =>
      s.square ? cols : Math.min(maxItems(s), Math.floor(LIMITS.gridCells / Math.max(1, w))),
  };
}

/**
 * A grid after pasting cells at row `i`, column `j`, grown to fit them. Cells past the
 * limits are left out and `over` hears about them.
 */
export function pasteGrid(
  s: Spec,
  g: Grid,
  cells: string[][],
  i: number,
  j: number,
  over?: Over,
): Grid {
  const room = gridRoom(s);
  const w = Math.max(0, ...cells.slice(0, LIMITS.itemsMax).map((r) => r.length));
  let cols = Math.min(room.cols, Math.max(g.columns.length, j + w));
  let rows = Math.min(room.rows(cols), Math.max(g.rows.length, i + cells.length));
  if (s.square) rows = cols = Math.max(rows, cols);
  if (over) {
    if (i + cells.length > rows) over(overRows(i + cells.length, room.rows(cols)));
    // Spreadsheets often copy empty cells past the last column.
    let used = 0;
    for (const r of cells)
      for (let b = r.length - 1; b >= used; b--)
        if (r[b].trim()) {
          used = b + 1;
          break;
        }
    if (j + used > cols) over(overCols(j + used, room.cols));
  }
  const out = resizeGrid(s, g, rows, cols);
  cells.forEach((r, a) => {
    if (i + a >= rows) return;
    r.forEach((c, b) => {
      if (j + b < cols) out.rows[i + a][j + b] = cellFrom(s.of, c);
    });
  });
  return out;
}

/**
 * A whole grid from delimited text. `headed` says the text names its columns in the first
 * row and its rows in the first column. Otherwise that is guessed.
 */
export function gridFromText(
  s: Spec,
  text: string,
  old: Grid,
  headed = false,
  over?: Over,
): Grid | null {
  let cells = pasted(text, true);
  if (!cells.length) return null;
  const name = (t: string | undefined, d: string) => t?.trim().slice(0, LIMITS.gridName) || d;
  const wordy = (c: string | undefined) =>
    !!c?.trim() && s.of?.kind === 'number' && Number.isNaN(readFor(s.of, c));
  let labels: string[] | undefined;
  if (s.labels) {
    const w = Math.max(...cells.slice(0, LIMITS.itemsMax).map((r) => r.length));
    if (w > 1 && (headed || !s.of || cells.slice(1).some((r) => wordy(r[0])))) {
      labels = cells.map((r) => r[0] ?? '');
      cells = cells.map((r) => r.slice(1));
    }
  }
  const head = headed || (cells.length > 1 && (!s.of || cells[0].some(wordy)));
  const body = head ? cells.slice(1) : cells;
  const names = head ? cells[0].map((c, j) => name(c, `Column ${j + 1}`)) : old.columns;
  const start: Grid = {
    columns: [],
    rows: [],
    ...(s.labels ? { labels: [] } : {}),
  };
  const g = pasteGrid(s, start, body, 0, 0, over);
  if (!body.length) {
    const w = Math.min(gridRoom(s).cols, names.length);
    if (head && names.length > w) over?.(overCols(names.length, w));
    Object.assign(g, resizeGrid(s, g, s.square ? w : 0, w));
  }
  g.columns = g.columns.map((c, j) => names[j] ?? c);
  if (g.labels) {
    const given = labels ? (head ? labels.slice(1) : labels) : (old.labels ?? []);
    g.labels = g.labels.map((l, i) => name(given[i], l));
  }
  return g;
}

/** Now on the person's own clock, in the form a field takes. */
export function nowFor(s: Spec, d = new Date()): string {
  const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes());
  const t = writeDateTime(local / 1000);
  return s.kind === 'date' ? t.slice(0, 10) : s.kind === 'time' ? t.slice(11) : t;
}
