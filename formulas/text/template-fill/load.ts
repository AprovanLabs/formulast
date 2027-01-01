// Reads CSV, TSV, or a JSON array of objects into one table. The same loader is copied to
// formulas/text/template-fill/load.ts, because categories can't share code.
import { f, type Grid, plural, refuse } from 'formulast';
import { type Cell, parseCsv, readCell, sniff } from 'formulast/lib/csv';

export type { Cell };

export const MAX = {
  chars: 20000,
  rows: 1000,
  columns: 40,
  cells: 8000,
  name: 80,
  cell: 2000,
  /** Largest magnitude a computed number may have, so that sums stay finite. */
  number: 1e100,
};

export interface Table {
  columns: string[];
  rows: Cell[][];
  notes: string[];
}

export const tableInput = (label = 'Table', maxLength = MAX.chars) =>
  f.bulk({
    label,
    syntax: 'csv',
    maxLength,
    help: 'CSV or TSV with a header row, cells pasted from a spreadsheet, or a JSON array of objects. Up to 1000 rows, 40 columns, and 8000 cells.',
  });

export const gridOutput = (label: string, help?: string) =>
  f.grid({ label, help, max: MAX.rows, maxColumns: 60 });

export const notesOutput = () => f.optional(f.text({ label: 'Notes' }));
export const notesText = (notes: string[]) => (notes.length ? notes.join(' ') : null);

export const RFC4180 = {
  title: 'RFC 4180: Common Format and MIME Type for CSV Files',
  url: 'https://www.rfc-editor.org/rfc/rfc4180',
};

export const clip = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** A cell as text. Empty cells give ''. */
export const textOf = (c: Cell) => (c === null ? '' : String(c));

/**
 * Types one cell. Decimals of any written length are numbers. Values of 1e15 or more, in
 * any notation, stay text so that long IDs keep every digit.
 */
export function typeCell(text: string): Cell {
  if (text === '') return null;
  const h = text.charCodeAt(0);
  // Most words can't be numbers or booleans.
  if (
    ((h >= 97 && h <= 122) || (h >= 65 && h <= 90)) &&
    h !== 116 &&
    h !== 84 &&
    h !== 102 &&
    h !== 70
  )
    return text;
  const c = readCell(text);
  if (typeof c !== 'number') return c;
  if (Math.abs(c) >= 1e15) return text;
  return c === 0 ? 0 : c;
}

/** A column of digit codes, some with leading zeros, stays text throughout. */
export function keepCodes(rows: Cell[][], w: number, from = 0) {
  for (let j = from; j < w; j++) {
    let coded = false;
    for (const r of rows) {
      const c = r[j];
      if (typeof c === 'string' && c.charCodeAt(0) === 48) {
        coded = true;
        break;
      }
    }
    if (!coded) continue;
    if (
      rows.every((r) => r[j] === null || (typeof r[j] !== 'boolean' && /^\d+$/.test(String(r[j]))))
    )
      for (const r of rows) if (typeof r[j] === 'number') r[j] = String(r[j]);
  }
}

/** `base` followed by `suffix`, shortened to fit a column name. */
export const suffixed = (base: string, suffix: string) =>
  base.slice(0, MAX.name - suffix.length) + suffix;

/** A name not in `taken` (lowercase), which it joins. */
export function freeName(name: string, taken: Set<string>): string {
  let out = name;
  for (let k = 2; taken.has(out.toLowerCase()); k++) out = suffixed(name, `_${k}`);
  taken.add(out.toLowerCase());
  return out;
}

function nameColumns(raw: string[], notes: string[], fail: (m: string) => never): string[] {
  const given = raw.map((r, i) => {
    const n = r.trim();
    if (n.length > MAX.name)
      fail(`The name of column ${i + 1} is longer than ${MAX.name} characters.`);
    return n;
  });
  const reserved = new Set(given.filter(Boolean).map((n) => n.toLowerCase()));
  const taken = new Set<string>();
  const renamed: string[] = [];
  let blank = 0;
  const out = given.map((n, i) => {
    if (n && !taken.has(n.toLowerCase())) {
      taken.add(n.toLowerCase());
      return n;
    }
    const base = n || `Column ${i + 1}`;
    let name = base;
    for (let k = 2; reserved.has(name.toLowerCase()) || taken.has(name.toLowerCase()); k++)
      name = suffixed(base, `_${k}`);
    taken.add(name.toLowerCase());
    if (n) renamed.push(`"${n}" to "${name}"`);
    else blank++;
    return name;
  });
  if (blank) notes.push(`Named ${plural(blank, 'unnamed column')} by position.`);
  if (renamed.length)
    notes.push(
      `Renamed repeated columns: ${renamed.slice(0, 3).join(', ')}${renamed.length > 3 ? `, and ${renamed.length - 3} more` : ''}.`,
    );
  return out;
}

function checkSize(rows: number, columns: number, fail: (m: string) => never) {
  if (columns > MAX.columns) fail(`The table has ${columns} columns. The limit is ${MAX.columns}.`);
  if (rows > MAX.rows) fail(`The table has ${rows} rows. The limit is ${MAX.rows}.`);
  if (rows * columns > MAX.cells)
    fail(`The table has ${rows * columns} cells. The limit is ${MAX.cells}.`);
}

/** The header's delimiter. A tab outside quotes wins, as in cells pasted from a spreadsheet. */
function delimiterOf(t: string): string {
  let quoted = false;
  let end = 0;
  for (; end < t.length; end++) {
    const ch = t[end];
    if (ch === '"') quoted = !quoted;
    else if (!quoted) {
      if (ch === '\t') return '\t';
      if (ch === '\n' || ch === '\r') break;
    }
  }
  return sniff(t.slice(0, end).replace(/[\r\n]/g, ' '));
}

/** Refuses text after a closing quote and counts rows before parsing them all. */
function scanCsv(t: string, d: string, fail: (m: string) => never) {
  const n = t.length;
  let i = 0;
  let row = 1;
  let start = 0;
  let cells = 0;
  const stop = (ch: string) => ch === d || ch === '\n' || ch === '\r';
  while (i < n) {
    if (t[i] === '"') {
      i++;
      for (;;) {
        const q = t.indexOf('"', i);
        if (q < 0) fail(`A quoted cell in record ${row} never closes.`);
        if (t[q + 1] === '"') i = q + 2;
        else {
          i = q + 1;
          break;
        }
      }
      if (i < n && !stop(t[i]))
        fail(
          `Record ${row} has text right after a closing quote. Put the whole cell inside the quotes and double any quote inside it.`,
        );
    }
    while (i < n && !stop(t[i])) i++;
    if (++cells > MAX.cells * 2) fail(`The table has too many cells. The limit is ${MAX.cells}.`);
    if (t[i] === d) {
      i++;
      continue;
    }
    if (i > start) row++;
    if (row > MAX.rows + 2) fail(`The table has more than ${MAX.rows} rows.`);
    i += t[i] === '\r' && t[i + 1] === '\n' ? 2 : 1;
    start = i;
  }
}

type Read = (text: string, row: number, col: number) => Cell;

function fromCsv(t: string, read: Read, notes: string[], fail: (m: string) => never): Table {
  const d = delimiterOf(t);
  if (t.includes('"')) scanCsv(t, d, fail);
  const [head, ...body] = parseCsv(t, d);
  if (!head) fail('Enter a table with a header row.');
  const w = head.length;
  checkSize(body.length, w, fail);
  const columns = nameColumns(head, notes, fail);
  let short = 0;
  const rows = body.map((r, i) => {
    if (r.length > w)
      for (let j = w; j < r.length; j++)
        if (r[j].trim())
          fail(
            `Data row ${i + 1} has ${r.length} cells but the header has ${w}. Quote cells that contain the delimiter, or add a header for each column.`,
          );
    if (r.length < w) short++;
    const out: Cell[] = new Array(w);
    for (let j = 0; j < w; j++) out[j] = read(j < r.length ? r[j] : '', i, j);
    return out;
  });
  if (short) notes.push(`Filled ${plural(short, 'short row')} with empty cells.`);
  keepCodes(rows, w);
  return { columns, rows, notes };
}

function fromJson(t: string, read: Read, notes: string[], fail: (m: string) => never): Table {
  let data: unknown;
  try {
    data = JSON.parse(t);
  } catch {
    fail(
      'This looks like JSON but is not valid JSON. Check for missing quotes, commas, or brackets.',
    );
  }
  if (!Array.isArray(data)) fail('JSON input must be an array of objects, one per row.');
  const list = data as unknown[];
  if (!list.length) fail('The JSON array is empty.');
  checkSize(list.length, 0, fail);
  list.forEach((r, i) => {
    if (typeof r !== 'object' || r === null || Array.isArray(r))
      fail(`JSON item ${i + 1} is not an object. Give an array of objects, one per row.`);
  });

  // Walk the valid text to keep key order and the written form of numbers.
  let i = 0;
  const ws = () => {
    while (i < t.length && t.charCodeAt(i) <= 32) i++;
  };
  const str = () => {
    const s = i++;
    for (;;) {
      i = t.indexOf('"', i);
      let b = i - 1;
      while (t[b] === '\\') b--;
      i++;
      if ((i - 2 - b) % 2 === 0) return JSON.parse(t.slice(s, i)) as string;
    }
  };
  const index = new Map<string, number>();
  const names: string[] = [];
  const records: [number, string][][] = [];
  let nested = false;
  ws();
  i++;
  for (let r = 0; r < list.length; r++) {
    ws();
    if (t[i] === ',') i++;
    ws();
    i++;
    const rec: [number, string][] = [];
    const seen = new Set<number>();
    ws();
    while (t[i] !== '}') {
      if (t[i] === ',') i++;
      ws();
      const k = str();
      let j = index.get(k);
      if (j === undefined) {
        j = names.length;
        index.set(k, j);
        names.push(k);
        if (names.length > MAX.columns) fail(`The table has more than ${MAX.columns} columns.`);
      }
      if (seen.has(j)) fail(`JSON item ${r + 1} repeats the key "${clip(k)}".`);
      seen.add(j);
      ws();
      i++;
      ws();
      const s = i;
      let v: string;
      if (t[i] === '"') v = str();
      else if (t[i] === '{' || t[i] === '[') {
        let depth = 0;
        do {
          const ch = t[i];
          if (ch === '"') {
            str();
            continue;
          }
          if (ch === '{' || ch === '[') {
            if (++depth > 32) fail('The JSON is nested too deeply.');
          } else if (ch === '}' || ch === ']') depth--;
          i++;
        } while (depth > 0);
        // Drop spaces outside strings but keep numbers as written.
        v = t.slice(s, i).replace(/("(?:[^"\\]|\\.)*")|\s+/g, '$1');
        nested = true;
      } else {
        while (t[i] !== ',' && t[i] !== '}' && t.charCodeAt(i) > 32) i++;
        v = t.slice(s, i);
        if (v === 'null') v = '';
      }
      rec.push([j, v]);
      ws();
    }
    i++;
    records.push(rec);
  }
  if (!names.length) fail('The JSON objects have no keys.');
  checkSize(records.length, names.length, fail);
  const columns = nameColumns(names, notes, fail);
  const rows = records.map((rec, r) => {
    const out: Cell[] = new Array(names.length).fill(null);
    for (const [j, v] of rec) out[j] = read(v, r, j);
    return out;
  });
  keepCodes(rows, names.length);
  if (nested) notes.push('Nested JSON values are kept as JSON text.');
  return { columns, rows, notes };
}

/**
 * Reads a table. With `raw`, cells keep their written text and only empty ones are null.
 * `field` is the input to blame and `what` names the table in messages.
 */
export function loadTable(text: string, field: string, what = '', raw = false): Table {
  const fail = (m: string): never => refuse(what ? `${what}: ${m}` : m, field);
  const read: Read = (s, r, c) => {
    if (s.length > MAX.cell)
      fail(`The cell in data row ${r + 1}, column ${c + 1} is longer than ${MAX.cell} characters.`);
    return raw ? (s === '' ? null : s) : typeCell(s);
  };
  let t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  t = t.replace(/^(?: *\r?\n)+/, '');
  const head = t.trimStart();
  if (!head) fail('Enter a table.');
  if (/^\[\s*([{["\]]|$)/.test(head) || /^\[\s*-?\d[\d\s.,eE+-]*\]\s*$/.test(head))
    return fromJson(head.trimEnd(), read, [], fail);
  if (/^\{\s*["}]/.test(head))
    fail('JSON input must be an array of objects, such as [{"name": "Ana"}].');
  return fromCsv(t, read, [], fail);
}

/** Approximate characters a grid takes in the output. */
function sizeOf(rows: Cell[][]): number {
  let n = 0;
  for (const r of rows) {
    n += 3;
    for (const c of r) n += c === null ? 5 : typeof c === 'string' ? c.length + 3 : 8;
  }
  return n;
}

/** A plain grid for output, refused when it is too large. */
export function toGrid(columns: string[], rows: Cell[][], most = 70000): Grid {
  if (columns.length > 60)
    refuse(`The result would have ${columns.length} columns. The limit is 60.`);
  if (rows.length > MAX.rows || rows.length * columns.length > 10000)
    refuse(
      `The result would have ${rows.length} rows. The limit is ${MAX.rows} rows and 10000 cells.`,
    );
  const g = { columns, rows };
  if (sizeOf(rows) * 6 > most && JSON.stringify(g).length > most)
    refuse('The result is too large to show. Use a smaller table.');
  return g;
}
