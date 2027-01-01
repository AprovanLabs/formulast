import { refuse } from 'formulast';
import { clip, Dict } from '../_shared/w1-json-core';
import { JsonError, locator, type Node, parseJson } from '../_shared/w1-json-parse';

/** A number kept as its literal text. */
export type Num = { n: string };
export type Cell = string | boolean | null | Num;
export type Format = 'csv' | 'tsv' | 'json' | 'md' | 'sql';
export type Table = { columns: string[]; rows: Cell[][]; notes: string[] };

export const MAX_COLS = 100;
export const MAX_ROWS = 2000;
export const MAX_CELLS = 10000;

export const no = (m: string): never => refuse(m, 'source');

function limit(rows: number, cols: number) {
  if (cols > MAX_COLS) no(`The table has more than ${MAX_COLS} columns.`);
  if (rows > MAX_ROWS) no(`The table has more than ${MAX_ROWS} rows.`);
  if (rows * cols > MAX_CELLS) no(`The table has more than ${MAX_CELLS} cells.`);
}

// ---------- CSV and TSV ----------

export function readDelimited(t: string, d: string): string[][] {
  const rows: string[][] = [];
  const n = t.length;
  let i = 0;
  while (i < n) {
    if (t[i] === '\n' || t[i] === '\r') {
      i++;
      continue;
    }
    const row: string[] = [];
    const at = rows.length + 1;
    for (;;) {
      let cell = '';
      if (t[i] === '"') {
        i++;
        for (;;) {
          const q = t.indexOf('"', i);
          if (q < 0) no(`A quoted cell in record ${at} is never closed.`);
          cell += t.slice(i, q);
          if (t[q + 1] === '"') {
            cell += '"';
            i = q + 2;
          } else {
            i = q + 1;
            break;
          }
        }
        if (i < n && t[i] !== d && t[i] !== '\n' && t[i] !== '\r')
          no(`Unexpected text after a closing quote in record ${at}.`);
      } else {
        let j = i;
        while (j < n && t[j] !== d && t[j] !== '\n' && t[j] !== '\r') j++;
        cell = t.slice(i, j);
        i = j;
      }
      row.push(cell);
      if (row.length > MAX_COLS) limit(0, row.length);
      if (t[i] === d) {
        i++;
        continue;
      }
      i += t[i] === '\r' && t[i + 1] === '\n' ? 2 : 1;
      break;
    }
    rows.push(row);
    limit(rows.length - 1, row.length);
  }
  return rows;
}

/** Names columns and squares off the rows. */
export function fromGrid(grid: string[][], header: boolean): Table {
  if (!grid.length) no('The table is empty.');
  const notes: string[] = [];
  const body = header ? grid.slice(1) : grid;
  let width = grid[0].length;
  if (!header) for (const r of body) width = Math.max(width, r.length);
  limit(body.length, width);
  let short = 0;
  const rows = body.map((r, i) => {
    if (r.length > width)
      no(
        `Data row ${i + 1} has ${r.length} cells but the header has ${width}. Quote cells that contain the delimiter.`,
      );
    if (r.length === width) return r as Cell[];
    short++;
    const out: Cell[] = r.slice();
    while (out.length < width) out.push(null);
    return out;
  });
  if (short)
    notes.push(`${short} short row${short > 1 ? 's were' : ' was'} padded with empty cells.`);
  const columns = header ? grid[0] : Array.from({ length: width }, (_, i) => `column${i + 1}`);
  return { columns, rows, notes };
}

// ---------- JSON ----------

function literal(n: Node): string {
  if (n.t === 'a') return `[${n.items.map(literal).join(',')}]`;
  if (n.t === 'o') return `{${n.raws.map((k, i) => `${k}:${literal(n.vals[i])}`).join(',')}}`;
  return n.raw;
}

export function readJson(t: string): Table {
  let root: Node;
  try {
    root = parseJson(t, 64).root;
  } catch (e) {
    if (!(e instanceof JsonError)) throw e;
    const [l, c] = locator(t)(e.at);
    return no(`Invalid JSON at line ${l}, column ${c}: ${e.message}`);
  }
  const items =
    root.t === 'o'
      ? [root]
      : root.t === 'a'
        ? root.items
        : no('JSON input must be an array of objects.');
  if (!items.length) no('The JSON array is empty.');
  limit(items.length, 0);
  const index = new Dict<number>();
  const columns: string[] = [];
  const maps: Cell[][] = [];
  let nested = false;
  items.forEach((it, r) => {
    if (it.t !== 'o') {
      no(`JSON item ${r + 1} is not an object. Give an array of objects.`);
      return;
    }
    const row: Cell[] = [];
    for (let i = 0; i < it.keys.length; i++) {
      const k = it.keys[i];
      let c = index.get(k);
      if (c === undefined) {
        c = columns.length;
        limit(0, c + 1);
        index.set(k, c);
        columns.push(k);
      } else if (row[c] !== undefined) no(`JSON item ${r + 1} repeats the key "${clip(k, 40)}".`);
      const v = it.vals[i];
      if (v.t === 's') row[c] = v.v;
      else if (v.t === 'n') row[c] = { n: v.raw };
      else if (v.t === 'l') row[c] = v.raw === 'null' ? null : v.raw === 'true';
      else {
        nested = true;
        row[c] = literal(v);
      }
    }
    maps.push(row);
  });
  if (!columns.length) no('The JSON objects have no properties.');
  limit(items.length, columns.length);
  return {
    columns,
    rows: maps.map((m) => columns.map((_, c) => (m[c] === undefined ? null : m[c]))),
    notes: nested ? ['Nested JSON values were written as JSON text.'] : [],
  };
}

// ---------- Markdown ----------

const PUNCT = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';
const ENTITY: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

function splitMd(line: string): string[] {
  let t = line.trim();
  if (t[0] === '|') t = t.slice(1);
  const cells: string[] = [];
  let cur = '';
  let ended = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    ended = false;
    if (c === '\\' && i + 1 < t.length) {
      cur += c + t[++i];
    } else if (c === '|') {
      cells.push(cur);
      cur = '';
      ended = true;
    } else cur += c;
  }
  if (!ended) cells.push(cur);
  return cells;
}

function mdText(raw: string): string {
  const t = raw.trim();
  let out = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '\\' && i + 1 < t.length && PUNCT.includes(t[i + 1])) {
      out += t[++i];
      continue;
    }
    if (c === '<') {
      const m = /^<br\s*\/?>/i.exec(t.slice(i, i + 8));
      if (m) {
        out += '\n';
        i += m[0].length - 1;
        continue;
      }
    }
    if (c === '&') {
      const m = /^&(#[xX][0-9a-fA-F]{1,6}|#\d{1,7}|[a-z]{2,4});/.exec(t.slice(i, i + 12));
      if (m) {
        const e = m[1];
        let s: string | null = null;
        if (e[0] === '#') {
          const cp =
            e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
          if (cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff))
            s = String.fromCodePoint(cp);
        } else if (Object.hasOwn(ENTITY, e)) s = ENTITY[e];
        if (s !== null) {
          out += s;
          i += m[0].length - 1;
          continue;
        }
      }
    }
    out += c;
  }
  return out;
}

const isRule = (line: string) =>
  line.includes('-') && splitMd(line).every((c) => /^:?-+:?$/.test(c.trim()));

const lines = (t: string) => t.split(/\r\n|\r|\n/);

export function readMd(t: string): Table {
  const ls = lines(t);
  let i = 0;
  while (i < ls.length && !ls[i].trim()) i++;
  if (i + 1 >= ls.length || !isRule(ls[i + 1]))
    no('A Markdown table needs a header row followed by a delimiter row such as | --- | --- |.');
  const head = splitMd(ls[i]);
  if (splitMd(ls[i + 1]).length !== head.length)
    no('The Markdown delimiter row has a different number of cells than the header.');
  limit(0, head.length);
  const grid = [head.map(mdText)];
  for (i += 2; i < ls.length; i++) {
    if (!ls[i].trim()) {
      if (ls.slice(i).some((l) => l.trim()))
        no('Give a single Markdown table with no text after it.');
      break;
    }
    grid.push(splitMd(ls[i]).map(mdText));
    limit(grid.length - 1, head.length);
  }
  return fromGrid(grid, true);
}

// ---------- SQL ----------

const WORD = /[A-Za-z_\u0080-\uffff][\w$\u0080-\uffff]*/y;
const SQLNUM = /[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/y;

/** Rewrites a SQL numeric literal in JSON syntax. */
function jsonNum(s: string): string {
  const m = /^([-+]?)(\d*)(?:\.(\d*))?(.*)$/.exec(s)!;
  const whole = m[2].replace(/^0+/, '') || '0';
  return `${m[1] === '-' ? '-' : ''}${whole}${m[3] ? `.${m[3]}` : ''}${m[4]}`;
}

const MY: Record<string, string> = {
  '0': '\u0000',
  b: '\b',
  n: '\n',
  r: '\r',
  t: '\t',
  Z: '\u001a',
};

export function readSql(t: string, backslashes: boolean): Table {
  let i = 0;
  const n = t.length;
  const fail = (m: string): never => {
    const [l, c] = locator(t)(Math.min(i, n));
    return no(`SQL at line ${l}, column ${c}: ${m}`);
  };
  const ws = () => {
    for (;;) {
      while (i < n && /\s/.test(t[i])) i++;
      if (t.startsWith('--', i)) {
        while (i < n && t[i] !== '\n') i++;
      } else if (t.startsWith('/*', i)) {
        const e = t.indexOf('*/', i + 2);
        if (e < 0) fail('unclosed comment.');
        i = e + 2;
      } else return;
    }
  };
  const scan = (re: RegExp) => {
    re.lastIndex = i;
    const m = re.exec(t);
    if (!m) return null;
    i += m[0].length;
    return m[0];
  };
  const kw = (w: string) => {
    ws();
    const at = i;
    const got = scan(WORD);
    if (got?.toUpperCase() === w) return true;
    i = at;
    return false;
  };
  const eat = (c: string) => {
    ws();
    if (t[i] !== c) return false;
    i++;
    return true;
  };
  const need = (c: string) => {
    if (!eat(c)) fail(`expected "${c}".`);
  };
  const quoted = (close: string, esc: boolean) => {
    i++;
    let out = '';
    for (;;) {
      if (i >= n) fail('unclosed quote.');
      const c = t[i++];
      if (c === close) {
        if (t[i] !== close) return out;
        out += c;
        i++;
      } else if (esc && c === '\\' && i < n) {
        const e = t[i++];
        out += Object.hasOwn(MY, e) ? MY[e] : e === '%' || e === '_' ? `\\${e}` : e;
      } else out += c;
    }
  };
  const ident = () => {
    ws();
    const c = t[i];
    if (c === '"' || c === '`') return quoted(c, false);
    if (c === '[') return quoted(']', false);
    return scan(WORD) ?? fail('expected a name.');
  };
  const value = (): Cell => {
    ws();
    const c = t[i];
    if (c === "'") return quoted("'", backslashes);
    if ((c === 'N' || c === 'n') && t[i + 1] === "'") {
      i++;
      return quoted("'", backslashes);
    }
    if (c === '"') return fail('double-quoted values are not supported; use single quotes.');
    const num = scan(SQLNUM);
    if (num !== null) return { n: jsonNum(num) };
    const at = i;
    const w = scan(WORD)?.toUpperCase();
    if (w === 'NULL') return null;
    if (w === 'TRUE') return true;
    if (w === 'FALSE') return false;
    i = at;
    return fail(
      'only literal values are supported: quoted strings, numbers, TRUE, FALSE, and NULL.',
    );
  };

  let table: string | null = null;
  let columns: string[] = [];
  const rows: Cell[][] = [];
  ws();
  while (i < n) {
    if (eat(';')) {
      ws();
      continue;
    }
    if (!kw('INSERT')) fail('expected INSERT.');
    kw('IGNORE');
    if (!kw('INTO')) fail('expected INTO.');
    const name = [ident()];
    while (eat('.')) name.push(ident());
    if (!eat('(')) fail('INSERT needs a column list, as in INSERT INTO t (a, b) VALUES (1, 2).');
    const cols = [ident()];
    while (eat(',')) {
      cols.push(ident());
      limit(0, cols.length);
    }
    need(')');
    const id = JSON.stringify(name);
    if (table === null) {
      table = id;
      columns = cols;
    } else if (id !== table || JSON.stringify(cols) !== JSON.stringify(columns))
      fail('all statements must insert into the same table and columns.');
    if (!kw('VALUES') && !kw('VALUE')) fail('expected VALUES.');
    do {
      need('(');
      const row = [value()];
      while (eat(',')) {
        row.push(value());
        limit(0, row.length);
      }
      ws();
      if (t[i] !== ')') fail('expected ")" after a value. Expressions are not supported.');
      i++;
      if (row.length !== cols.length)
        fail(`expected ${cols.length} values but found ${row.length}.`);
      rows.push(row);
      limit(rows.length, cols.length);
    } while (eat(','));
    ws();
    if (i < n && !eat(';'))
      fail('expected ";" after the values. Clauses such as ON CONFLICT are not supported.');
    ws();
  }
  if (table === null) no('No INSERT statement found.');
  return { columns, rows, notes: [] };
}

// ---------- detection ----------

function countOutside(line: string, d: string) {
  let n = 0;
  let q = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') q = !q;
    else if (!q && line[i] === d) n++;
  }
  return n;
}

export function detect(t: string): Format {
  const s = t.trimStart();
  let k = 0;
  // Skip leading SQL comments.
  while (k < s.length) {
    if (s.startsWith('--', k)) {
      const e = s.indexOf('\n', k);
      k = e < 0 ? s.length : e + 1;
    } else if (s.startsWith('/*', k)) {
      const e = s.indexOf('*/', k + 2);
      k = e < 0 ? s.length : e + 2;
    } else if (/\s/.test(s[k])) k++;
    else break;
  }
  if (/^insert\s+(ignore\s+)?into\s/i.test(s.slice(k, k + 200))) return 'sql';
  if (/^\[\s*(\{|\])/.test(s.slice(0, 2000)) || /^\{\s*("|\})/.test(s.slice(0, 2000)))
    return 'json';
  if (s[0] === '[' && s.trimEnd().endsWith(']')) {
    try {
      JSON.parse(s);
      return 'json';
    } catch {
      // Not JSON; read it as text.
    }
  }
  const ls = lines(s.slice(0, 20000)).slice(0, 2);
  if (
    ls.length === 2 &&
    (ls[0].includes('|') || ls[1].includes('|')) &&
    isRule(ls[1]) &&
    splitMd(ls[0]).length === splitMd(ls[1]).length
  )
    return 'md';
  const tabs = countOutside(ls[0], '\t');
  return tabs > 0 && tabs >= countOutside(ls[0], ',') ? 'tsv' : 'csv';
}
