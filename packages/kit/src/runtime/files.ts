// Files a widget offers to download or open. The host builds them from its own results.
import { resolved } from '../core/evaluate';
import {
  type Grid,
  LIMITS,
  maxText,
  type Row,
  type Scalar,
  type Spec,
  type Syntax,
  type Value,
  type Values,
} from '../core/fields';
import type { Specs } from '../core/formula';
import { writeCsv } from '../lib/csv';

/** Extension and media type of each kind of text. */
export const FILE_TYPES: Record<Syntax, [string, string]> = {
  text: ['txt', 'text/plain'],
  csv: ['csv', 'text/csv'],
  tsv: ['tsv', 'text/tab-separated-values'],
  json: ['json', 'application/json'],
  ics: ['ics', 'text/calendar'],
  svg: ['svg', 'image/svg+xml'],
  md: ['md', 'text/markdown'],
  sql: ['sql', 'application/sql'],
  xml: ['xml', 'application/xml'],
  yaml: ['yaml', 'application/yaml'],
  toml: ['toml', 'application/toml'],
  css: ['css', 'text/css'],
  diff: ['diff', 'text/x-diff'],
  srt: ['srt', 'application/x-subrip'],
  vtt: ['vtt', 'text/vtt'],
};

/** What kind of file an output downloads as, if any. */
export function fileKind(s: Spec): Syntax | undefined {
  if (s.hidden) return undefined;
  if (s.kind === 'table' || s.kind === 'grid') return 'csv';
  if (s.kind === 'json') return 'json';
  return s.kind === 'text' && s.syntax && Object.hasOwn(FILE_TYPES, s.syntax)
    ? s.syntax
    : undefined;
}

/** The longest text an input takes from a file, or 0 when it takes none. */
export function openLimit(s: Spec): number {
  if (s.kind === 'json' || (s.kind === 'text' && s.syntax)) return maxText(s);
  return s.kind === 'grid' ? LIMITS.gridFile : 0;
}

export interface FileOut {
  name: string;
  type: string;
  kind: Syntax;
  text: string;
}

/** Keeps spreadsheets from running a cell as a formula. */
const inert = (c: Scalar | null | undefined): Scalar | null =>
  typeof c === 'string' &&
  /^[=+\-@\t\r]/.test(c) &&
  !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(c)
    ? `'${c}`
    : (c ?? null);

function contents(s: Spec, v: Value): string {
  if (s.kind === 'json') return `${JSON.stringify(v, null, 2)}\n`;
  if (s.kind === 'grid') {
    const g = v as Grid;
    const rows = g.labels
      ? [['', ...g.columns], ...g.rows.map((r, i) => [g.labels![i], ...r])]
      : [g.columns, ...g.rows];
    return `${writeCsv(rows.map((r) => r.map(inert)))}\r\n`.replace(/(?<!\r)\n/g, '\r\n');
  }
  if (s.kind === 'table') {
    const cols = Object.keys(s.columns!);
    const head = cols.map((c) => {
      const col = s.columns![c];
      const u = col.format === 'duration' ? 's' : col.format === 'percent' ? '%' : col.unit;
      return u ? `${col.label} (${u})` : col.label;
    });
    const rows = (v as Row[]).map((r) => cols.map((c) => inert(r[c])));
    return `${writeCsv([head.map(inert), ...rows])}\r\n`.replace(/(?<!\r)\n/g, '\r\n');
  }
  return String(v);
}

/** The file for one output of a run, or null when there is none. */
export function fileOf(
  spec: Pick<Specs, 'inputs' | 'outputs'> & { id: string },
  inputs: Values,
  outputs: Values,
  name: string,
): FileOut | null {
  if (!Object.hasOwn(spec.outputs, name) || !Object.hasOwn(outputs, name)) return null;
  const s = resolved(spec, inputs, outputs).outputs[name];
  const kind = fileKind(s);
  const v = outputs[name];
  if (!kind || v === null || v === undefined || v === '') return null;
  const [ext, type] = FILE_TYPES[kind];
  const part = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  return {
    name: `${`${spec.id}-${part}`.replace(/[^a-z0-9-]/g, '').slice(0, 100)}.${ext}`,
    type,
    kind,
    text: contents(s, v),
  };
}
