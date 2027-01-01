import { Refused, refuse } from 'formulast';
import { budget, type Expr, FUNCTIONS, type Node, parse } from 'formulast/lib/expr';
import { type Cell, clip, freeName, MAX, textOf, typeCell } from '../_shared/w1-table-load';
import {
  columnList,
  columnNamed,
  compileFilter,
  findColumn,
  keyOf,
  order,
  splitList,
  unquote,
} from '../_shared/w1-table-ops';

export interface Sheet {
  columns: string[];
  rows: Cell[][];
}
export interface Log {
  line: number;
  step: string;
  rows: number;
  columns: number;
}

const MAX_STEPS = 30;
const MAX_WORK = 60000;

const USAGE: Record<string, string> = {
  select: 'select name, price',
  drop: 'drop notes, internal',
  rename: 'rename qty to quantity, amt to amount',
  filter: 'filter price > 10 and status = open',
  sort: 'sort region, price desc',
  dedupe: 'dedupe email',
  split: 'split name by " " into first, last',
  fill: 'fill price with 0',
  limit: 'limit 10 offset 5',
  unpivot: 'unpivot jan, feb as month, sales',
  derive: 'derive total = price * qty',
  trim: 'trim name, city',
  lower: 'lower email',
  upper: 'upper code',
  title: 'title name',
};
const ALIAS = new Map([
  ['where', 'filter'],
  ['distinct', 'dedupe'],
  ['lowercase', 'lower'],
  ['uppercase', 'upper'],
  ['titlecase', 'title'],
  ['melt', 'unpivot'],
]);

/** Index just past a quoted run at `i`, or `i` when none starts there. */
function skipQuote(s: string, i: number): number {
  const q = s[i];
  if ((q !== '"' && q !== "'") || (i > 0 && !/[\s,=(+\-*/<>?:]/.test(s[i - 1]))) return i;
  for (let j = i + 1; j < s.length; j++)
    if (s[j] === q) {
      if (s[j + 1] === q) j++;
      else return j;
    }
  return i;
}

/** Splits at the first standalone keyword outside quotes. */
function cut(s: string, words: string): [string, string] | null {
  const re = new RegExp(`\\s(?:${words})\\s`, 'iy');
  for (let i = 0; i < s.length; i++) {
    const e = skipQuote(s, i);
    if (e > i) i = e;
    else if (/\s/.test(s[i])) {
      re.lastIndex = i;
      const m = re.exec(s);
      if (m) return [s.slice(0, i).trim(), s.slice(i + m[0].length).trim()];
    }
  }
  return null;
}

function newName(s: string): string {
  const n = unquote(s).trim();
  if (!n) refuse('A new column needs a name.');
  if (n.length > MAX.name) refuse(`Column names can have at most ${MAX.name} characters.`);
  return n;
}

function need(cols: string[], s: string, use: string): number[] {
  const out = columnList(cols, s);
  if (!out.length) refuse(`Name at least one column, as in: ${use}`);
  return out;
}

function fits(rows: number, cols: number) {
  if (cols > 60) refuse(`This would make ${cols} columns. The limit is 60.`);
  if (rows > MAX.rows || rows * cols > MAX.cells)
    refuse(
      `This would make ${rows} rows of ${cols} columns. The limit is ${MAX.rows} rows and ${MAX.cells} cells.`,
    );
}

const pick = (t: Sheet, cols: number[]): Sheet => ({
  columns: cols.map((j) => t.columns[j]),
  rows: t.rows.map((r) => cols.map((j) => r[j])),
});

function free(cols: string[], name: string) {
  if (findColumn(cols, name) >= 0) refuse(`There is already a column named "${name}".`);
}

const size = (n: Node): number =>
  1 +
  (n.op === 'call'
    ? n.args.reduce((s, a) => s + size(a), 0)
    : n.op === 'if'
      ? size(n.c) + size(n.a) + size(n.b)
      : ('a' in n ? size(n.a) : 0) + ('b' in n ? size(n.b) : 0));

/** Rewrites column references to safe names, so any column can be used. */
function bind(src: string, cols: string[]) {
  const used: number[] = [];
  const ref = (j: number) => {
    let k = used.indexOf(j);
    if (k < 0) k = used.push(j) - 1;
    return ` v${k} `;
  };
  let out = '';
  let i = 0;
  const tok = /(\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[A-Za-z_][A-Za-z0-9_]*/y;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const e = src.indexOf(ch, i + 1);
      if (e < 0) refuse('A quoted column name in the expression never closes.');
      const name = src.slice(i + 1, e);
      const j = findColumn(cols, name);
      if (j < 0)
        refuse(
          `No column "${clip(name)}". Expressions work on numbers only; quotes are for column names with spaces.`,
        );
      out += ref(j);
      i = e + 1;
      continue;
    }
    tok.lastIndex = i;
    const m = tok.exec(src);
    if (!m) {
      out += ch;
      i++;
      continue;
    }
    const w = m[0];
    i += w.length;
    if (!/^[A-Za-z_]/.test(w) || w === 'and' || w === 'or' || w === 'not') {
      out += w;
      continue;
    }
    const call = /^\s*\(/.test(src.slice(i, i + 20));
    const j = findColumn(cols, w);
    if (j >= 0 && !(call && FUNCTIONS.includes(w))) out += ref(j);
    else if (j < 0 && !call && !['pi', 'e', 'tau', 'of'].includes(w)) columnNamed(cols, w);
    else out += w;
  }
  const pair = /(?:^|[^A-Za-z0-9_])v(\d+)\s+v(\d+)\b/.exec(out);
  if (pair)
    refuse(`Put an operator between "${cols[used[+pair[1]]]}" and "${cols[used[+pair[2]]]}".`);
  return { out, used };
}

function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|[\s\-/(])(\S)/g, (_, a, b) => a + b.toUpperCase());
}

const mapCells = (t: Sheet, cols: number[], fn: (c: Cell) => Cell): Sheet => {
  const on = new Set(cols);
  return {
    columns: t.columns,
    rows: t.rows.map((r) => r.map((c, j) => (on.has(j) ? fn(c) : c))),
  };
};

function apply(
  t: Sheet,
  verb: string,
  arg: string,
  work: { left: number },
  notes: string[],
): Sheet {
  const cols = t.columns;
  const use = USAGE[verb];
  const usage = (): never => refuse(`Write it like: ${use}`);
  switch (verb) {
    case 'select':
      return pick(t, need(cols, arg, use));
    case 'drop': {
      const gone = need(cols, arg, use);
      const keep = cols.map((_, j) => j).filter((j) => !gone.includes(j));
      if (!keep.length) refuse('That would drop every column.');
      return pick(t, keep);
    }
    case 'rename': {
      if (!arg) usage();
      const next = cols.slice();
      const done = new Set<number>();
      for (const part of splitList(arg)) {
        const p = cut(part, 'to|as|->');
        if (!p) usage();
        const j = columnNamed(cols, p![0]);
        if (done.has(j)) refuse(`Column "${cols[j]}" is renamed twice.`);
        done.add(j);
        next[j] = newName(p![1]);
      }
      const seen = new Set<string>();
      for (const c of next) {
        if (seen.has(c.toLowerCase())) refuse(`There is already a column named "${c}".`);
        seen.add(c.toLowerCase());
      }
      return { columns: next, rows: t.rows };
    }
    case 'filter':
      if (!arg) usage();
      return { columns: cols, rows: t.rows.filter(compileFilter(arg, cols, t.rows)) };
    case 'sort': {
      if (!arg) usage();
      const body = findColumn(cols, arg) < 0 ? arg.replace(/^by\s+/i, '') : arg;
      const keys = splitList(body).map((part) => {
        if (!part) usage();
        const whole = findColumn(cols, part);
        if (whole >= 0) return { j: whole, desc: false };
        const m = /^(.*\S)\s+(asc|desc|ascending|descending)$/i.exec(part);
        if (m) return { j: columnNamed(cols, m[1]), desc: m[2][0].toLowerCase() === 'd' };
        if (part[0] === '-') return { j: columnNamed(cols, part.slice(1)), desc: true };
        return { j: columnNamed(cols, part), desc: false };
      });
      const rows = t.rows.slice().sort((a, b) => {
        for (const k of keys) {
          const d = order(a[k.j], b[k.j], k.desc);
          if (d) return d;
        }
        return 0;
      });
      return { columns: cols, rows };
    }
    case 'dedupe': {
      const on = arg ? columnList(cols, arg) : cols.map((_, j) => j);
      const seen = new Set<string>();
      return {
        columns: cols,
        rows: t.rows.filter((r) => {
          const k = keyOf(r, on);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        }),
      };
    }
    case 'limit': {
      const m = /^(\d{1,6})(?:\s+offset\s+(\d{1,6}))?$/i.exec(arg);
      if (!m) usage();
      const from = Number(m![2] ?? 0);
      return { columns: cols, rows: t.rows.slice(from, from + Number(m![1])) };
    }
    case 'fill': {
      const p = cut(arg, 'with');
      if (!p) usage();
      const on = need(cols, p![0], use);
      const v = typeCell(unquote(p![1]));
      if (v === null) refuse('Give a value to fill with.');
      return mapCells(t, on, (c) => (c === null ? v : c));
    }
    case 'trim':
    case 'lower':
    case 'upper':
    case 'title': {
      const on = arg ? columnList(cols, arg) : cols.map((_, j) => j);
      const fn =
        verb === 'trim'
          ? (s: string) => s.trim()
          : verb === 'lower'
            ? (s: string) => s.toLowerCase()
            : verb === 'upper'
              ? (s: string) => s.toUpperCase()
              : titleCase;
      return mapCells(t, on, (c) => {
        if (typeof c !== 'string') return c;
        const s = fn(c);
        if (s.length > MAX.cell) refuse(`A cell would be longer than ${MAX.cell} characters.`);
        return verb === 'trim' && s !== c ? typeCell(s) : s;
      });
    }
    case 'split': {
      const p = cut(arg, 'by|on');
      if (!p) usage();
      const j = columnNamed(cols, p![0]);
      const rest = p![1];
      let sep: string;
      let tail: string;
      const e = skipQuote(rest, 0);
      if (e > 0) {
        sep = unquote(rest.slice(0, e + 1));
        tail = rest.slice(e + 1).trim();
      } else {
        const m = /^(\S+)\s*(.*)$/.exec(rest);
        if (!m) usage();
        sep = m![1];
        tail = m![2];
      }
      if (!sep) refuse('Give the text to split on.');
      let names: string[] = [];
      if (tail) {
        const m = /^into\s+(.+)$/i.exec(tail);
        if (!m) usage();
        names = splitList(m![1]).map(newName);
      }
      const parts = t.rows.map((r) =>
        r[j] === null ? [] : textOf(r[j]).split(sep, names.length ? undefined : 61),
      );
      let n = names.length;
      if (!n) {
        n = 1;
        for (const x of parts) n = Math.max(n, x.length);
        fits(t.rows.length, cols.length + n);
        const taken = new Set(cols.map((c) => c.toLowerCase()));
        names = Array.from({ length: n }, (_, k) =>
          freeName(`${cols[j].slice(0, 70)}_${k + 1}`, taken),
        );
      } else {
        fits(t.rows.length, cols.length + n);
        const all = cols.slice();
        for (const name of names) {
          free(all, name);
          all.push(name);
        }
      }
      return {
        columns: [...cols, ...names],
        rows: t.rows.map((r, i) => {
          const x = parts[i];
          const out = r.slice();
          for (let k = 0; k < n; k++) {
            const v =
              k >= x.length ? '' : k === n - 1 && x.length > n ? x.slice(k).join(sep) : x[k];
            out.push(typeCell(v.trim()));
          }
          return out;
        }),
      };
    }
    case 'unpivot': {
      const p = cut(arg, 'as|into');
      const on = need(cols, p ? p[0] : arg, use);
      const keep = cols.map((_, j) => j).filter((j) => !on.includes(j));
      const names = p ? splitList(p[1]).map(newName) : ['variable', 'value'];
      if (names.length !== 2)
        refuse('Give two new column names, as in: unpivot jan, feb as month, sales');
      const next = keep.map((j) => cols[j]);
      for (const name of names) {
        free(next, name);
        next.push(name);
      }
      fits(t.rows.length * on.length, next.length);
      const rows: Cell[][] = [];
      for (const r of t.rows) {
        const base = keep.map((j) => r[j]);
        for (const j of on) rows.push([...base, cols[j], r[j]]);
      }
      return { columns: next, rows };
    }
    default: {
      // derive
      const e = skipQuote(arg, 0);
      const at = arg.indexOf('=', e);
      if (at < 1) usage();
      const name = newName(arg.slice(0, at));
      const src = arg.slice(at + 1).trim();
      if (!src) usage();
      const { out, used } = bind(src, cols);
      const vars = used.map((_, k) => `v${k}`);
      let x: Expr;
      try {
        x = parse(out, { variables: vars, budget: work });
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        return refuse(
          e.message
            .replace(/ at position \d+/, '')
            .replace(/"v(\d+)"/g, (m, k) => (used[+k] === undefined ? m : `"${cols[used[+k]]}"`)),
        );
      }
      const cost = size(x.ast) * t.rows.length;
      if (cost > work.left)
        refuse(
          'These expressions take too much work for this many rows. Simplify them or filter first.',
        );
      const old = findColumn(cols, name);
      if (old < 0) fits(t.rows.length, cols.length + 1);
      const scope: Record<string, number> = {};
      let failed = 0;
      const rows = t.rows.map((r, i) => {
        let v: Cell = 0;
        for (let k = 0; k < used.length; k++) {
          const c = r[used[k]];
          if (c === null) v = null;
          else if (typeof c === 'string')
            refuse(`Column "${cols[used[k]]}" needs numbers, but row ${i + 1} has "${clip(c)}".`);
          else scope[vars[k]] = Number(c);
        }
        if (v !== null) {
          v = x.evaluate(scope);
          if (!Number.isFinite(v) || Math.abs(v) > MAX.number) {
            v = null;
            failed++;
          } else if (v === 0) v = 0;
        }
        const row = r.slice();
        row[old < 0 ? cols.length : old] = v;
        return row;
      });
      if (failed)
        notes.push(
          `"${name}" had no usable result in ${failed} ${failed === 1 ? 'row' : 'rows'}, left empty.`,
        );
      return { columns: old < 0 ? [...cols, name] : cols, rows };
    }
  }
}

export function transform(start: Sheet, text: string, notes: string[]) {
  let t = start;
  const log: Log[] = [];
  const work = budget(25000);
  let spent = 0;
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line[0] === '#') return;
    if (log.length >= MAX_STEPS) refuse(`Use at most ${MAX_STEPS} steps.`, 'steps');
    const m = /^([A-Za-z]+)\s*(.*)$/.exec(line);
    const word = m ? m[1].toLowerCase() : '';
    const verb = ALIAS.get(word) ?? word;
    const where = `Line ${i + 1}`;
    if (!Object.hasOwn(USAGE, verb))
      refuse(
        `${where}: unknown step "${clip(line.split(/\s/)[0], 20)}". Steps are: ${Object.keys(USAGE).join(', ')}.`,
        'steps',
      );
    spent +=
      (t.rows.length + 1) *
      (verb === 'sort'
        ? 20
        : verb === 'filter'
          ? 10 + 4 * (line.match(/\s(?:and|or)\s/gi)?.length ?? 0)
          : verb === 'limit' || verb === 'rename'
            ? 0
            : t.columns.length);
    if (spent > MAX_WORK)
      refuse(
        `${where}: too many steps for a table this large. Filter or limit rows earlier.`,
        'steps',
      );
    try {
      t = apply(t, verb, m![2].trim(), work, notes);
    } catch (e) {
      if (e instanceof Refused) refuse(`${where} (${verb}): ${e.message}`, 'steps');
      throw e;
    }
    log.push({ line: i + 1, step: line, rows: t.rows.length, columns: t.columns.length });
  });
  if (!log.length) refuse('Enter at least one step, such as: sort name', 'steps');
  return { t, log };
}
