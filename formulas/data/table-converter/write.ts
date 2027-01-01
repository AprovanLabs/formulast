import { refuse } from 'formulast';
import { numberIssue } from '../_shared/w1-json-parse';
import type { Cell, Table } from './read';

export const text = (c: Cell): string =>
  c === null ? '' : typeof c === 'object' ? c.n : String(c);

const PLAIN = /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/;

/** Reads a text cell as a number, boolean, or null when that loses nothing. */
export function infer(c: Cell): Cell {
  if (typeof c !== 'string') return c;
  if (c === '') return null;
  if (/^(true|false)$/i.test(c)) return c.toLowerCase() === 'true';
  if (c.length <= 40 && PLAIN.test(c)) {
    const issue = numberIssue(c);
    if (!issue) return { n: c };
  }
  return c;
}

export function writeDelimited(t: Table, d: string): string {
  const one = t.columns.length === 1;
  const cell = (s: string) =>
    (one && s === '') || s.includes(d) || /["\r\n]|^\s|\s$/.test(s)
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  const out = [t.columns.map(cell).join(d)];
  for (const r of t.rows) out.push(r.map((c) => cell(text(c))).join(d));
  return out.join('\n');
}

export function writeJson(t: Table): string {
  if (!t.rows.length) return '[]';
  const keys = t.columns.map((k) => JSON.stringify(k));
  const val = (c: Cell) =>
    typeof c === 'string' ? JSON.stringify(c) : c === null ? 'null' : text(c);
  const vals = t.rows.map((r) => r.map(val));
  const pretty = `[\n${vals.map((r) => `  {\n${r.map((c, i) => `    ${keys[i]}: ${c}`).join(',\n')}\n  }`).join(',\n')}\n]`;
  if (pretty.length <= 50000) return pretty;
  return `[\n${vals.map((r) => `{${r.map((c, i) => `${keys[i]}:${c}`).join(',')}}`).join(',\n')}\n]`;
}

const len = (s: string) => {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0xdc00 || c > 0xdfff) n++;
  }
  return n;
};

export function mdEscape(s: string): string {
  const out = s.replace(/[\\`*_[\]<>|~&]/g, '\\$&').replace(/\r\n|\r|\n/g, '<br>');
  // Keep leading and trailing spaces, which Markdown would trim.
  const ent = (w: string) => w.replace(/[\s\S]/g, (c) => `&#${c.charCodeAt(0)};`);
  const core = out.trim();
  if (core.length === out.length) return out;
  if (!core) return ent(out);
  const a = out.length - out.trimStart().length;
  return ent(out.slice(0, a)) + core + ent(out.slice(a + core.length));
}

export function writeMd(t: Table, pad: boolean): string {
  const head = t.columns.map(mdEscape);
  const body = t.rows.map((r) => r.map((c) => mdEscape(text(c))));
  const w = head.map((h) => (pad ? Math.max(3, len(h)) : 0));
  if (pad)
    for (const r of body) for (let i = 0; i < r.length; i++) w[i] = Math.max(w[i], len(r[i]));
  const total = w.reduce((a, b) => a + b + 3, 0) * (body.length + 2);
  const fill = pad && total <= 50000;
  const line = (r: string[]) =>
    `| ${r.map((c, i) => (fill ? c + ' '.repeat(w[i] - len(c)) : c)).join(' | ')} |`;
  return [line(head), `| ${w.map((x) => '-'.repeat(fill ? x : 3)).join(' | ')} |`]
    .concat(body.map(line))
    .join('\n');
}

export type Dialect = 'standard' | 'mysql' | 'sqlite';

export function writeSql(t: Table, table: string, dialect: Dialect, perRow: boolean): string {
  const my = dialect === 'mysql';
  const id = (s: string) => {
    if (s.includes('\u0000')) refuse('SQL names cannot contain a NUL character.', 'source');
    return my ? `\`${s.replace(/`/g, '``')}\`` : `"${s.replace(/"/g, '""')}"`;
  };
  const parts = table.trim().split('.');
  if (parts.some((p) => !p.trim()))
    refuse('Enter a table name such as orders or public.orders.', 'tableName');
  const val = (c: Cell) => {
    if (c === null) return 'NULL';
    if (typeof c === 'boolean')
      return dialect === 'sqlite' ? (c ? '1' : '0') : c ? 'TRUE' : 'FALSE';
    if (typeof c === 'object') return c.n;
    if (c.includes('\u0000')) refuse('SQL text values cannot contain a NUL character.', 'source');
    let s = c.replace(/'/g, "''");
    if (my) s = s.replace(/\\/g, '\\\\');
    return `'${s}'`;
  };
  const into = `INSERT INTO ${parts.map((p) => id(p.trim())).join('.')} (${t.columns.map(id).join(', ')}) VALUES`;
  const rows = t.rows.map((r) => `(${r.map(val).join(', ')})`);
  if (!rows.length) return '';
  return perRow ? rows.map((r) => `${into} ${r};`).join('\n') : `${into}\n${rows.join(',\n')};`;
}
