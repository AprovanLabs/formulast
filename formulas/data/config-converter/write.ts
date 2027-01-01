import { refuse } from 'formulast';
import { type Ctx, clip, isClock, isTable, type Node, Num, Stamp, type Table } from './tree';

const u4 = (c: string) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`;
// Characters some readers treat as line breaks or reject raw.
const ODD = /[\x7f-\x9f\u2028\u2029\ufeff\ufffe\uffff]/g;
const quote = (s: string) => JSON.stringify(s).replace(ODD, u4);

function num(n: Num, yaml = false): string {
  const s = String(n.v);
  if (!n.float) return s;
  if (Object.is(n.v, -0)) return '-0.0';
  const e = s.indexOf('e');
  if (e < 0) return s.includes('.') ? s : `${s}.0`;
  if (!yaml) return s;
  const m = s.slice(0, e);
  return `${m.includes('.') ? m : `${m}.0`}${s.slice(e)}`;
}

export function writeJson(n: Node, ctx: Ctx, ind: string): string {
  const go = (v: Node, pad: string): string => {
    if (v === null || typeof v === 'boolean') return String(v);
    if (typeof v === 'string') return JSON.stringify(v);
    if (v instanceof Num) return num(v);
    if (v instanceof Stamp) {
      ctx.note('dates', v.text);
      return JSON.stringify(v.text);
    }
    const inner = pad + ind;
    const parts = Array.isArray(v)
      ? v.map((x) => go(x, inner))
      : [...v].map(([k, x]) => `${JSON.stringify(k)}:${ind ? ' ' : ''}${go(x, inner)}`);
    const [o, c] = Array.isArray(v) ? '[]' : '{}';
    if (!parts.length) return o + c;
    return ind ? `${o}\n${inner}${parts.join(`,\n${inner}`)}\n${pad}${c}` : o + parts.join(',') + c;
  };
  return go(n, '');
}

const RISKY = /^(?:y|n|yes|no|on|off|true|false|null)$/i;
const yamlStr = (s: string) =>
  /^[A-Za-z_/](?:[A-Za-z0-9_ ./@-]*[A-Za-z0-9_./@-])?$/.test(s) && !RISKY.test(s) && s.length < 200
    ? s
    : quote(s);

const filled = (v: Node) => (Array.isArray(v) ? v.length > 0 : isTable(v) && v.size > 0);

export function writeYaml(n: Node, ctx: Ctx): string {
  const scalar = (v: Node): string => {
    if (v === null || typeof v === 'boolean') return String(v);
    if (typeof v === 'string') return yamlStr(v);
    if (v instanceof Num) return num(v, true);
    if (v instanceof Stamp) {
      if (!isClock(v)) return v.text;
      ctx.note('dates', v.text);
      return quote(v.text);
    }
    return Array.isArray(v) ? '[]' : '{}';
  };
  const out: string[] = [];
  // `lead` replaces the indentation on the first line, for "- " items.
  const go = (v: Node, pad: string, lead: string) => {
    let first = lead;
    const open = () => {
      const p = first;
      first = pad;
      return p;
    };
    if (Array.isArray(v))
      for (const x of v) {
        if (filled(x)) go(x, `${pad}  `, `${open()}- `);
        else out.push(`${open()}- ${scalar(x)}`);
      }
    else
      for (const [k, x] of v as Table) {
        const key = k.length > 500 ? refuse('A key is too long to write as YAML.') : yamlStr(k);
        if (filled(x)) {
          out.push(`${open()}${key}:`);
          go(x, `${pad}  `, `${pad}  `);
        } else out.push(`${open()}${key}: ${scalar(x)}`);
      }
  };
  if (!filled(n)) return scalar(n);
  go(n, '', '');
  return out.join('\n');
}

export type Nulls = 'refuse' | 'omit' | 'empty';

const tkey = (k: string) => (/^[A-Za-z0-9_-]+$/.test(k) ? k : quote(k));
const tableList = (v: Node): v is Table[] => Array.isArray(v) && v.length > 0 && v.every(isTable);

export function writeToml(root: Node, ctx: Ctx, nulls: Nulls): string {
  if (!isTable(root))
    refuse('TOML needs named keys at the top level. Wrap the value in an object first.', 'to');
  const nul = (path: string): string => {
    if (nulls === 'refuse')
      refuse(
        `TOML has no null, but "${clip(path)}" is null. Choose to drop nulls or write them as empty text.`,
        'nulls',
      );
    ctx.note('nulls', path);
    return '""';
  };
  const drop = (v: Node, path: string) => {
    if (v !== null || nulls !== 'omit') return false;
    ctx.note('nulls', path);
    return true;
  };
  const inline = (v: Node, path: string): string => {
    if (v === null) return nul(path);
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'string') return quote(v);
    if (v instanceof Num) return num(v);
    if (v instanceof Stamp) return v.text;
    if (Array.isArray(v))
      return `[${v
        .map((x, i) => [x, `${path}[${i}]`] as const)
        .filter(([x, p]) => !drop(x, p))
        .map(([x, p]) => inline(x, p))
        .join(', ')}]`;
    const parts: string[] = [];
    for (const [k, x] of v) {
      const p = `${path}.${k}`;
      if (!drop(x, p)) parts.push(`${tkey(k)} = ${inline(x, p)}`);
    }
    return parts.length ? `{ ${parts.join(', ')} }` : '{}';
  };
  const out: string[] = [];
  const go = (t: Table, path: string[], head: string | null) => {
    const body: string[] = [];
    const later: [string, Node][] = [];
    for (const [k, x] of t) {
      const p = [...path, k].join('.');
      if (isTable(x) || tableList(x)) later.push([k, x]);
      else if (!drop(x, p)) body.push(`${tkey(k)} = ${inline(x, p)}`);
    }
    if (head !== null && (body.length || !later.length || head[1] === '[')) {
      if (out.length) out.push('');
      out.push(head);
    }
    for (const b of body) out.push(b);
    for (const [k, x] of later) {
      const sub = [...path, k];
      const name = sub.map(tkey).join('.');
      if (isTable(x)) go(x, sub, `[${name}]`);
      else for (const e of x as Table[]) go(e, sub, `[[${name}]]`);
    }
  };
  go(root as Table, [], null);
  return out.join('\n');
}
