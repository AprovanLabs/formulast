import { check, refuse } from 'formulast';
import { columnIndex, parseCsv, sniff, writeCsv } from 'formulast/lib/csv';
import type { Random } from 'formulast/lib/random';

export const MAX_ROWS = 3000;
export const MAX_OUT = 50000;

export interface Data {
  csv: boolean;
  head: string[];
  rows: string[][];
  delimiter: string;
}

export function readData(text: string, csv: boolean): Data {
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  let d: Data;
  if (csv) {
    const delimiter = sniff(t.trimStart());
    const [head, ...rows] = parseCsv(t.trim(), delimiter, 'data');
    check(head && rows.length, 'Enter a header row and at least one row of data.', 'data');
    check(rows.length <= MAX_ROWS, `Use at most ${MAX_ROWS} rows.`, 'data');
    const names = head.map((h, i) => h.trim() || `Column ${i + 1}`);
    const seen = new Set<string>();
    for (const n of names) {
      check(!seen.has(n.toLowerCase()), `Two columns are named "${n.slice(0, 40)}".`, 'data');
      seen.add(n.toLowerCase());
    }
    rows.forEach((r, i) => {
      check(
        r.length <= names.length,
        `Row ${i + 1} has ${r.length} cells but the header has ${names.length}.`,
        'data',
      );
      while (r.length < names.length) r.push('');
    });
    d = { csv, head: names, rows, delimiter };
  } else {
    const rows = t
      .split(/\r\n|\r|\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => [l]);
    check(rows.length, 'Enter at least one item, one per line.', 'data');
    check(rows.length <= MAX_ROWS, `Use at most ${MAX_ROWS} items.`, 'data');
    d = { csv, head: ['item'], rows, delimiter: ',' };
  }
  return d;
}

export function write(d: Data, picks: number[]): string {
  if (!picks.length) return '';
  const rows = picks.map((i) => d.rows[i]);
  let size = 0;
  for (const r of rows) for (const c of r) size += c.length + 1;
  const tooLong = `The result would pass ${MAX_OUT} characters. Draw fewer items or shorten them.`;
  check(size <= MAX_OUT + 1, tooLong, 'count');
  const out = d.csv ? writeCsv([d.head, ...rows], d.delimiter) : rows.map((r) => r[0]).join('\n');
  check(out.length <= MAX_OUT, tooLong, 'count');
  return out;
}

export const find = (d: Data, name: string, field: string) =>
  columnIndex({ columns: d.head, rows: [] }, name, field);

export function weightsOf(d: Data, col: number): number[] {
  return d.rows.map((r, i) => {
    const c = r[col].trim();
    const w = c === '' ? NaN : Number(c);
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(c) || !(w >= 0 && w <= 1e100))
      refuse(`Row ${i + 1} needs a weight of 0 or more, but has "${c.slice(0, 30)}".`, 'data');
    return w;
  });
}

export const indices = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Draws with replacement in proportion to weight. */
export function drawMany(r: Random, w: number[], k: number): number[] {
  const cum: number[] = [];
  let total = 0;
  for (const x of w) {
    total += x;
    cum.push(total);
  }
  const out: number[] = [];
  for (let n = 0; n < k; n++) {
    const u = r.next() * total;
    let [lo, hi] = [0, w.length - 1];
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] > u) hi = mid;
      else lo = mid + 1;
    }
    while (w[lo] <= 0 || (lo > 0 && cum[lo] === cum[lo - 1])) lo--;
    out.push(lo);
  }
  return out;
}

/** Weighted draws without replacement (Efraimidis and Spirakis): smallest exponential clocks win. */
export function drawDistinct(r: Random, w: number[], k: number): number[] {
  const keys: [number, number][] = [];
  w.forEach((x, i) => {
    if (x > 0) keys.push([r.exponential() / x, i]);
  });
  keys.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return keys.slice(0, k).map((p) => p[1]);
}

export const ceilShare = (n: number, pct: number) => Math.ceil((n * pct) / 100 - 1e-9);

/**
 * Splits `k` places across groups in proportion to size by largest remainder.
 * With `keep`, each group holds back one member when the others can fill the places.
 */
export function apportion(sizes: number[], k: number, r: Random, keep: boolean): number[] {
  const n = sizes.reduce((a, b) => a + b, 0);
  if (k <= 0) return sizes.map(() => 0);
  const spare = n - sizes.filter((s) => s > 0).length;
  const cap = sizes.map((s) => (keep && spare >= k ? Math.max(0, s - 1) : s));
  const raw = sizes.map((s) => (k * s) / n);
  const out = raw.map((x, i) => Math.min(cap[i], Math.floor(x + 1e-9)));
  let left = k - out.reduce((a, b) => a + b, 0);
  const tie = r.shuffle(indices(sizes.length));
  while (left > 0) {
    const order = indices(sizes.length)
      .filter((i) => out[i] < cap[i])
      .sort((a, b) => raw[b] - out[b] - (raw[a] - out[a]) || tie[a] - tie[b]);
    for (const i of order) {
      if (!left) break;
      out[i]++;
      left--;
    }
  }
  return out;
}
