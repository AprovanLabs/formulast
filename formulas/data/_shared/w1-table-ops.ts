// Finding columns, comparing cells, and filtering rows.
import { Refused, refuse } from 'formulast';
import { type Cell, clip, textOf, typeCell } from './w1-table-load';

/** The index of a column, ignoring case, or -1. */
export function findColumn(columns: string[], name: string): number {
  const n = name.trim();
  const i = columns.indexOf(n);
  if (i >= 0) return i;
  const low = n.toLowerCase();
  return columns.findIndex((c) => c.toLowerCase() === low);
}

export const listOf = (columns: string[]) =>
  columns.slice(0, 12).join(', ') + (columns.length > 12 ? ', …' : '');

export function needColumn(columns: string[], name: string, field?: string): number {
  const i = findColumn(columns, name);
  if (i < 0) refuse(`No column "${clip(name.trim())}". Columns are: ${listOf(columns)}.`, field);
  return i;
}

/** Removes one pair of surrounding quotes. */
export function unquote(s: string): string {
  const t = s.trim();
  const q = t[0];
  if (t.length >= 2 && (q === '"' || q === "'") && t[t.length - 1] === q)
    return t
      .slice(1, -1)
      .split(q + q)
      .join(q);
  return t;
}

/** Index of the end of a quoted run starting at `i`, or -1 when it never closes. */
function closeQuote(s: string, i: number): number {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] !== q) continue;
    if (s[j + 1] === q) j++;
    else return j;
  }
  return -1;
}

/** Splits at commas outside quotes. */
export function splitList(s: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ((ch === '"' || ch === "'") && !s.slice(start, i).trim()) {
      const e = closeQuote(s, i);
      if (e > 0) i = e;
    } else if (ch === ',') {
      out.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(s.slice(start).trim());
  return out;
}

/** The column a written name means, quoted or not. */
export const columnNamed = (columns: string[], s: string, field?: string) => {
  const i = findColumn(columns, s);
  return i >= 0 ? i : needColumn(columns, unquote(s), field);
};

/** Distinct columns from a comma-separated list. Blank gives none. */
export function columnList(columns: string[], s: string, field?: string): number[] {
  if (!s.trim()) return [];
  const whole = findColumn(columns, s);
  if (whole >= 0) return [whole];
  const out: number[] = [];
  for (const part of splitList(s)) {
    if (!part) refuse('The list of columns has an empty entry.', field);
    const i = columnNamed(columns, part, field);
    if (out.includes(i)) refuse(`Column "${columns[i]}" is listed twice.`, field);
    out.push(i);
  }
  return out;
}

/** One string that identifies a combination of cells. */
export function keyOf(row: Cell[], cols: number[], norm?: (c: Cell) => Cell): string {
  if (cols.length === 1 && !norm) {
    const c = row[cols[0]];
    return c === null ? 'n' : `v${c}`;
  }
  let k = '';
  for (const j of cols) {
    const c = norm ? norm(row[j]) : row[j];
    if (c === null) k += 'n;';
    else {
      const s = String(c);
      k += `${s.length}:${s}`;
    }
  }
  return k;
}

const rank = (c: Cell) => (typeof c === 'number' ? 0 : typeof c === 'boolean' ? 1 : 2);

/** Orders present cells: numbers, then booleans, then text by character code. */
export function compare(a: Cell, b: Cell): number {
  if (a === b) return 0;
  const d = rank(a) - rank(b);
  if (d) return d;
  return (a as number) < (b as number) ? -1 : 1;
}

/** Like `compare`, with empty cells last in either direction. */
export function order(a: Cell, b: Cell, desc = false): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return desc ? compare(b, a) : compare(a, b);
}

// Filters

type Test = (row: Cell[]) => boolean;

const WORD_OPS =
  /^(is\s+not\s+(?:empty|null|blank)|is\s+(?:empty|null|blank)|not\s+contains|contains|starts\s+with|ends\s+with|not\s+in|in)(?=\s|\(|$)/i;
const SYM_OPS = /^(<=|>=|<>|!=|==|=|<|>)/;

export const FILTER_HELP =
  'For example: region = West and amount >= 100. Use = != < <= > >=, contains, starts with, ends with, in (a, b), is empty, is not empty, and, or.';

/** Finds where the column ends and which operator follows. */
function splitCondition(s: string, columns: string[], fail: (m: string) => never) {
  const opAt = (i: number) => {
    const rest = s.slice(i).trimStart();
    const m = SYM_OPS.exec(rest) ?? WORD_OPS.exec(rest);
    return m ? { op: m[1], value: rest.slice(m[1].length).trim() } : null;
  };
  if (s[0] === '"' || s[0] === "'") {
    const e = closeQuote(s, 0);
    if (e < 0) fail('A quoted column name never closes.');
    const found = opAt(e + 1);
    if (!found) fail(`Expected an operator after ${clip(s.slice(0, e + 1))}.`);
    return { col: needColumn(columns, unquote(s.slice(0, e + 1))), ...found! };
  }
  // Prefer the longest known column followed by an operator.
  let best: { col: number; op: string; value: string } | null = null;
  let first: { name: string; op: string } | null = null;
  const low = s.toLowerCase();
  for (let c = 0; c < columns.length; c++) {
    const n = columns[c].toLowerCase();
    if (!low.startsWith(n) || n.length !== columns[c].length) continue;
    const next = s[n.length] ?? '';
    if (!/[\s<>=!]/.test(next)) continue;
    const found = opAt(n.length);
    if (found && (!best || n.length > columns[best.col].length)) best = { col: c, ...found };
  }
  if (best) return best;
  for (let i = 1; i < s.length && !first; i++) {
    const ch = s[i];
    if (/[<>=!]/.test(ch) || (/\s/.test(ch) && !/\s/.test(s[i - 1]))) {
      const found = opAt(i);
      if (found) first = { name: s.slice(0, i).trim(), op: found.op };
    }
  }
  if (first) needColumn(columns, first.name);
  return fail(
    `Can't read the condition "${clip(s, 60)}". Write a column, an operator, and a value, such as amount > 10.`,
  );
}

/** Splits a filter at `and` and `or` outside quotes and parentheses. */
function splitFilter(s: string, fail: (m: string) => never) {
  const parts: string[] = [];
  const joins: string[] = [];
  let start = 0;
  let depth = 0;
  const word = /\s(and|or)\s/iy;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ((ch === '"' || ch === "'") && (i === 0 || /[\s=<>(,]/.test(s[i - 1]))) {
      const e = closeQuote(s, i);
      if (e < 0) {
        if (ch === '"') fail('A quote in the filter never closes.');
        continue;
      }
      i = e;
    } else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (!depth && /\s/.test(ch)) {
      word.lastIndex = i;
      const m = word.exec(s);
      if (m) {
        parts.push(s.slice(start, i).trim());
        joins.push(m[1].toLowerCase());
        i += m[0].length - 1;
        start = i + 1;
      }
    }
  }
  parts.push(s.slice(start).trim());
  return { parts, joins };
}

function literal(v: string, fail: (m: string) => never): Cell {
  if (!v) fail('A condition is missing its value. Use "is empty" to find empty cells.');
  const q = v[0];
  if (q === '"' || (q === "'" && closeQuote(v, 0) > 0)) {
    if (closeQuote(v, 0) !== v.length - 1)
      fail(`Unexpected text after the quoted value in ${clip(v, 60)}.`);
  } else if (/\s(like|between)\s|[=<>]|&&|\|\||(^|\s)(and|or)$/i.test(v))
    fail(
      `Can't read "${clip(v, 60)}". Join conditions with and or or, and quote values that contain those words.`,
    );
  const c = typeCell(unquote(v));
  if (c === null) fail('A condition has an empty value. Use "is empty" to find empty cells.');
  return c;
}

function condition(s: string, columns: string[], rows: Cell[][], fail: (m: string) => never): Test {
  if (!s) fail('A condition is missing beside "and" or "or".');
  const { col, op: written, value } = splitCondition(s, columns, fail);
  const op = written.toLowerCase().replace(/\s+/g, ' ');
  const name = columns[col];
  if (op.startsWith('is ')) {
    if (value) fail(`Unexpected "${clip(value)}" after "${op}".`);
    const want = op.startsWith('is not');
    return (r) => (r[col] !== null) === want;
  }
  if (op === 'in' || op === 'not in') {
    if (value[0] !== '(' || value[value.length - 1] !== ')')
      fail(`Write the values for "${op}" in parentheses, such as ${name} in (a, b).`);
    const set = new Set(splitList(value.slice(1, -1)).map((v) => String(literal(v, fail))));
    const want = op === 'in';
    return (r) => r[col] !== null && set.has(String(r[col])) === want;
  }
  const v = literal(value, fail);
  const vs = String(v);
  if (op === '=' || op === '==') return (r) => r[col] !== null && String(r[col]) === vs;
  if (op === '!=' || op === '<>') return (r) => r[col] !== null && String(r[col]) !== vs;
  if (op === '<' || op === '<=' || op === '>' || op === '>=') {
    const numeric = typeof v === 'number';
    for (const r of rows) {
      const c = r[col];
      if (c === null) continue;
      if (typeof c === 'boolean' || typeof v === 'boolean' || (typeof c === 'number') !== numeric)
        fail(
          `Can't compare "${clip(String(c))}" in column "${name}" with "${clip(vs)}" using ${op}. Compare numbers with numbers or text with text.`,
        );
    }
    const lo = op[0] === '<' ? -1 : 1;
    const eq = op.length === 2;
    return (r) => {
      const c = r[col];
      if (c === null) return false;
      const d = compare(c, v);
      return d === lo || (eq && d === 0);
    };
  }
  // Text operators look at the value as written.
  const w = unquote(value);
  if (op === 'contains') return (r) => r[col] !== null && textOf(r[col]).includes(w);
  if (op === 'not contains') return (r) => r[col] !== null && !textOf(r[col]).includes(w);
  if (op === 'starts with') return (r) => r[col] !== null && textOf(r[col]).startsWith(w);
  return (r) => r[col] !== null && textOf(r[col]).endsWith(w);
}

/** Compiles a filter. `and` binds tighter than `or`. */
export function compileFilter(
  src: string,
  columns: string[],
  rows: Cell[][],
  field?: string,
): Test {
  const fail = (m: string): never => refuse(m, field);
  try {
    const { parts, joins } = splitFilter(src.trim(), fail);
    if (parts.length > 20) fail('Use at most 20 conditions in one filter.');
    const groups: Test[][] = [[]];
    parts.forEach((p, i) => {
      if (i > 0 && joins[i - 1] === 'or') groups.push([]);
      groups[groups.length - 1].push(condition(p, columns, rows, fail));
    });
    if (groups.length === 1) {
      const g = groups[0];
      return g.length === 1 ? g[0] : (r) => g.every((t) => t(r));
    }
    return (r) => groups.some((g) => g.every((t) => t(r)));
  } catch (e) {
    if (e instanceof Refused) fail(e.message);
    throw e;
  }
}
