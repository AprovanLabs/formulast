// Reading pasted tables and describing their columns, for the batch 3 statistics widgets.
import { check, f, type Grid, refuse, type Scalar } from 'formulast';
import { csvGrid } from 'formulast/lib/csv';

export type Cell = Scalar | null;
export const BIG = 1e12;
/** Spread below this is treated as none, so ratios of scales stay finite. */
const TINY = 1e-60;

const MISSING = new Set(['', 'na', 'n/a', 'nan', 'null', '-', '--', '?', '.']);
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const GROUPED = /^[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

export const clip = (t: string, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** A cell as a number, `null` when missing, or its trimmed text. */
export function readValue(
  c: Cell,
  row: number,
  name: string,
  field: string,
): number | string | null {
  let v: number;
  if (c === null) return null;
  if (typeof c === 'number') v = c;
  else if (typeof c === 'boolean') return c ? 1 : 0;
  else {
    const t = c.trim();
    if (t.length <= 4 && MISSING.has(t.toLowerCase())) return null;
    if (t.length > 40) return t;
    let s = t.replace(/^−/, '-').replace(/^([-+]?)[$€£¥]\s?/, '$1');
    if (s.endsWith('%')) s = s.slice(0, -1).trimEnd();
    if (s.includes(',') && GROUPED.test(s)) s = s.replace(/,/g, '');
    if (!NUMBER.test(s)) return t;
    v = Number(s);
  }
  if (!(Math.abs(v) <= BIG))
    refuse(`Row ${row + 1} of “${clip(name)}” is outside −1e12 to 1e12.`, field);
  return v === 0 ? 0 : v;
}

/** Names with blanks filled and repeats numbered, each at most 80 characters. */
export function uniqueNames(names: readonly string[], fallback: string): string[] {
  const base = names.map((n, i) => n.trim() || `${fallback} ${i + 1}`);
  const taken = new Set(base.map((n) => n.toLowerCase()));
  const seen = new Set<string>();
  return base.map((n) => {
    let out = n;
    for (let k = 2; seen.has(out.toLowerCase()); k++) {
      const tail = ` (${k})`;
      out = n.slice(0, 80 - tail.length) + tail;
      while (taken.has(out.toLowerCase())) {
        k++;
        const more = ` (${k})`;
        out = n.slice(0, 80 - more.length) + more;
      }
    }
    seen.add(out.toLowerCase());
    return out;
  });
}

export interface Column {
  name: string;
  /** `numbers` for numeric columns, `text` for the rest. */
  kind: 'number' | 'text' | 'empty';
  numbers: (number | null)[];
  text: (string | null)[];
  /** Row of the first stray text in a mostly numeric column, or -1. */
  stray: number;
}

export function readColumns(g: Grid, field: string): Column[] {
  const names = uniqueNames(g.columns, 'Column');
  return names.map((name, j) => {
    const values = g.rows.map((r, i) => readValue(r[j], i, name, field));
    let nums = 0;
    let words = 0;
    let stray = -1;
    values.forEach((v, i) => {
      if (typeof v === 'number') nums++;
      else if (v !== null) {
        words++;
        if (stray < 0) stray = i;
      }
    });
    const kind = nums + words === 0 ? 'empty' : words === 0 ? 'number' : 'text';
    return {
      name,
      kind,
      numbers: kind === 'number' ? (values as (number | null)[]) : [],
      text:
        kind === 'text'
          ? g.rows.map((r, i) => (values[i] === null ? null : String(r[j]).trim()))
          : [],
      stray: nums > words ? stray : -1,
    };
  });
}

/** Refuses a column that holds numbers except for a few stray words. */
export function noStray(c: Column, field: string) {
  check(
    c.stray < 0,
    `“${clip(c.name)}” holds numbers, but row ${c.stray + 1} has “${clip(c.text[c.stray] ?? '', 30)}”. Fix it or leave the cell empty.`,
    field,
  );
}

/** The index of a named column, ignoring case. */
export function findColumn(cols: readonly Column[], name: string, field: string): number {
  const want = name.trim().toLowerCase();
  const i = cols.findIndex((c) => c.name.toLowerCase() === want);
  if (i < 0)
    refuse(
      `No column named “${clip(name.trim())}”. Columns are: ${clip(cols.map((c) => c.name).join(', '), 200)}.`,
      field,
    );
  return i;
}

/** Rows in which every given column has a value. */
export function completeRows(cols: readonly Column[], n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++)
    if (cols.every((c) => (c.kind === 'text' ? c.text[i] : c.numbers[i]) !== null)) out.push(i);
  return out;
}

export interface Moments {
  mean: number;
  /** Sum of squared deviations from the mean; 0 when the values don't vary. */
  ss: number;
  /** Deviations from the mean. */
  dev: number[];
}

/** Whether values between `lo` and `hi` differ by more than rounding. */
export const varies = (lo: number, hi: number) =>
  hi - lo >= TINY && hi - lo > Math.max(Math.abs(lo), Math.abs(hi)) * 1e-14;

export function moments(xs: ArrayLike<number>): Moments {
  const n = xs.length;
  let lo = Infinity;
  let hi = -Infinity;
  let t = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    t += x;
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  const dev = new Array<number>(n).fill(0);
  if (n === 0) return { mean: 0, ss: 0, dev };
  if (lo === hi) return { mean: lo, ss: 0, dev };
  let m = t / n;
  let fix = 0;
  for (let i = 0; i < n; i++) fix += xs[i] - m;
  m += fix / n;
  let ss = 0;
  for (let i = 0; i < n; i++) {
    const d = xs[i] - m;
    dev[i] = d;
    ss += d * d;
  }
  if (!varies(lo, hi)) return { mean: m, ss: 0, dev: dev.fill(0) };
  return { mean: m, ss, dev };
}

/** Indices of `xs` in ascending order of value. */
export function order(xs: ArrayLike<number>): number[] {
  const o: number[] = [];
  for (let i = 0; i < xs.length; i++) o.push(i);
  return o.sort((i, j) => xs[i] - xs[j]);
}

/** Ranks from 1. Ties share the average of their ranks. */
export function ranks(xs: ArrayLike<number>, sorted: ArrayLike<number> = order(xs)): number[] {
  const n = xs.length;
  const r = new Array<number>(n);
  for (let i = 0; i < n; ) {
    let j = i;
    while (j + 1 < n && xs[sorted[j + 1]] === xs[sorted[i]]) j++;
    for (let k = i; k <= j; k++) r[sorted[k]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}

/** A short list of names for a message. */
export const listing = (xs: readonly string[]) => (xs.length ? clip(xs.join(', '), 600) : null);

export const out = (label: string, help?: string) => f.number({ label, help });
export const maybe = (label: string, help?: string) => f.optional(f.number({ label, help }));

export const confidenceField = () =>
  f.percent({
    label: 'Confidence level',
    min: 50,
    max: 99.9,
    default: 95,
    advanced: true,
  });

/** A grid for examples, written compactly as CSV. */
export const sheet = (text: string) => csvGrid(text.trim());

/** Repeatable noise for worst-case probes. */
export function noiseGrid(rows: number, cols: number): Grid {
  let s = 12345;
  const next = () => {
    s = (s * 48271) % 2147483647;
    return Math.round((s / 2147483647) * 1000) / 10;
  };
  return {
    columns: Array.from({ length: cols }, (_, j) => `C${j + 1}`),
    rows: Array.from({ length: rows }, () => Array.from({ length: cols }, next)),
  };
}
