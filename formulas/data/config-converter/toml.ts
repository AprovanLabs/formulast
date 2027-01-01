import {
  type Ctx,
  clip,
  clock,
  codePoint,
  decimal,
  fail,
  intOf,
  isTable,
  MAX_DEPTH,
  type Node,
  stamp,
  type Table,
} from './tree';

const ESC = new Map([
  ['b', '\b'],
  ['t', '\t'],
  ['n', '\n'],
  ['f', '\f'],
  ['r', '\r'],
  ['"', '"'],
  ['\\', '\\'],
]);
const D = '\\d(?:_?\\d)*';
const DEC = /^[+-]?(?:0|[1-9](?:_?\d)*)$/;
const FLT = new RegExp(`^[+-]?(?:0|[1-9](?:_?\\d)*)(?:\\.${D}(?:[eE][+-]?${D})?|[eE][+-]?${D})$`);
const RADIX = /^(?:0x[0-9a-fA-F](?:_?[0-9a-fA-F])*|0o[0-7](?:_?[0-7])*|0b[01](?:_?[01])*)$/;
const BARE = /[A-Za-z0-9_-]+/y;
const WORD = /[^\s,\]}#]+/y;
const SPACED = /\d{4}-\d\d-\d\d \d\d:[^\s,\]}#]*/y;

type Kind = 'implicit' | 'explicit' | 'dotted' | 'frozen';

export function parseToml(s: string, ctx: Ctx): Table {
  let i = 0;
  let line = 1;
  const bad = (m: string): never => fail(m, line);
  const kind = new Map<Table, Kind>();
  const arrays = new Set<Node[]>();
  const depthOf = new Map<Table, number>();

  const table = (d: number, k: Kind): Table => {
    ctx.count(d, line);
    const t: Table = new Map();
    kind.set(t, k);
    depthOf.set(t, d);
    return t;
  };
  const ws = () => {
    while (s[i] === ' ' || s[i] === '\t') i++;
  };
  const ctrl = (c: number) => (c < 32 && c !== 9) || c === 127;
  const comment = () => {
    if (s[i] !== '#') return;
    ctx.note('comments', `line ${line}`);
    while (i < s.length && s[i] !== '\n')
      if (ctrl(s.charCodeAt(i++))) bad('Control character in a comment.');
  };
  const eol = () => {
    ws();
    comment();
    if (i < s.length && s[i] !== '\n')
      bad(`Unexpected "${clip(s.slice(i, i + 12).split('\n')[0])}" at the end of the line.`);
  };
  const gap = () => {
    for (;;) {
      ws();
      comment();
      if (s[i] !== '\n') return;
      i++;
      line++;
    }
  };

  const unescape1 = (): string => {
    const e = s[i++];
    if (e === 'u' || e === 'U') {
      const n = e === 'u' ? 4 : 8;
      const r = codePoint(s.slice(i, i + n), n, line);
      i += n;
      return r;
    }
    const r = ESC.get(e);
    if (r === undefined) bad(`Unknown escape "\\${e ?? ''}".`);
    return r!;
  };

  const str = (multi: boolean): string => {
    const q = s[i];
    const long = s.startsWith(q + q + q, i);
    if (long && !multi) bad('Keys cannot be multiline strings.');
    i += long ? 3 : 1;
    if (long && s[i] === '\n') {
      i++;
      line++;
    }
    let out = '';
    for (;;) {
      if (i >= s.length) bad('A string never closes.');
      const c = s[i];
      if (c === q) {
        if (!long) {
          i++;
          return out;
        }
        let n = 0;
        while (s[i + n] === q) n++;
        if (n >= 3) {
          if (n > 5) bad('Too many quotes in a row.');
          i += n;
          return out + q.repeat(n - 3);
        }
        out += q.repeat(n);
        i += n;
        continue;
      }
      if (c === '\n') {
        if (!long) bad('A string does not close on the same line.');
        line++;
      } else if (ctrl(s.charCodeAt(i))) bad('Control character in a string.');
      i++;
      if (c === '\\' && q === '"') {
        if (long) {
          let j = i;
          while (s[j] === ' ' || s[j] === '\t') j++;
          if (s[j] === '\n') {
            i = j;
            while (s[i] === ' ' || s[i] === '\t' || s[i] === '\n') if (s[i++] === '\n') line++;
            continue;
          }
        }
        out += unescape1();
      } else out += c;
    }
  };

  const keys = (): string[] => {
    const path: string[] = [];
    for (;;) {
      ws();
      if (s[i] === '"' || s[i] === "'") path.push(str(false));
      else {
        BARE.lastIndex = i;
        const m = BARE.exec(s);
        if (!m) bad('Expected a key. Keys with other characters need quotes.');
        path.push(m![0]);
        i += m![0].length;
      }
      if (path.length > MAX_DEPTH) bad(`Nesting goes deeper than ${MAX_DEPTH} levels.`);
      ws();
      if (s[i] !== '.') return path;
      i++;
    }
  };

  const pair = (t: Table) => {
    const path = keys();
    if (s[i] !== '=') bad(`Expected "=" after the key "${clip(path.join('.'))}".`);
    i++;
    ws();
    let cur = t;
    for (let k = 0; k < path.length - 1; k++) {
      const have = cur.get(path[k]);
      if (have === undefined) {
        const next = table(depthOf.get(cur)! + 1, 'dotted');
        cur.set(path[k], next);
        cur = next;
      } else if (isTable(have) && kind.get(have) === 'dotted') cur = have;
      else bad(`"${clip(path[k])}" is already defined and cannot be extended here.`);
    }
    const last = path[path.length - 1];
    if (cur.has(last)) bad(`The key "${clip(last)}" appears twice.`);
    cur.set(last, value(depthOf.get(cur)! + 1));
  };

  const value = (d: number): Node => {
    const c = s[i];
    if (c === '{') {
      i++;
      const t = table(d, 'explicit');
      ws();
      if (s[i] !== '}')
        for (;;) {
          pair(t);
          ws();
          if (s[i] === '}') break;
          if (s[i] !== ',') bad('Expected "," or "}". Inline tables must stay on one line.');
          i++;
        }
      i++;
      kind.set(t, 'frozen');
      return t;
    }
    ctx.count(d, line);
    if (c === '"' || c === "'") return str(true);
    if (c === '[') {
      i++;
      const a: Node[] = [];
      gap();
      while (s[i] !== ']') {
        a.push(value(d + 1));
        gap();
        if (s[i] === ',') {
          i++;
          gap();
        } else if (s[i] !== ']') bad('Expected "," or "]".');
      }
      i++;
      return a;
    }
    SPACED.lastIndex = i;
    let m = SPACED.exec(s);
    if (!m) {
      WORD.lastIndex = i;
      m = WORD.exec(s);
    }
    if (!m) return bad('Expected a value.');
    const w = m[0];
    i += w.length;
    if (w === 'true') return true;
    if (w === 'false') return false;
    if (DEC.test(w) || FLT.test(w)) return decimal(w.replace(/_/g, ''), line);
    if (RADIX.test(w)) return intOf(Number(w.replace(/_/g, '')), w, line);
    if (/^[+-]?(?:inf|nan)$/.test(w))
      bad(`${w} has no JSON equivalent. Quote it to keep it as text.`);
    const when = stamp(w) ?? clock(w);
    if (when) return when;
    if (/^\d{4}-\d\d-\d\d|^\d\d:\d\d/.test(w))
      bad(
        `"${clip(w)}" is not a supported date or time. Use a form like 2027-01-31 or 2027-01-31T08:30:00Z.`,
      );
    return bad(`"${clip(w)}" is not a valid TOML value. Text needs quotes.`);
  };

  const root = table(0, 'explicit');
  let cur = root;
  for (;;) {
    gap();
    if (i >= s.length) return root;
    if (s[i] === '[') {
      const many = s[i + 1] === '[';
      i += many ? 2 : 1;
      const path = keys();
      const close = many ? ']]' : ']';
      if (!s.startsWith(close, i)) bad(`Expected "${close}".`);
      i += close.length;
      cur = root;
      for (let k = 0; k < path.length - 1; k++) {
        const have = cur.get(path[k]);
        const d = depthOf.get(cur)! + 1;
        if (have === undefined) {
          const next = table(d, 'implicit');
          cur.set(path[k], next);
          cur = next;
        } else if (isTable(have) && kind.get(have) !== 'frozen') cur = have;
        else if (Array.isArray(have) && arrays.has(have)) cur = have[have.length - 1] as Table;
        else bad(`"${clip(path[k])}" is already defined and is not a table.`);
      }
      const last = path[path.length - 1];
      const have = cur.get(last);
      const d = depthOf.get(cur)! + 1;
      if (many) {
        if (have === undefined) {
          ctx.count(d, line);
          const a: Node[] = [table(d + 1, 'explicit')];
          arrays.add(a);
          cur.set(last, a);
          cur = a[0] as Table;
        } else if (Array.isArray(have) && arrays.has(have)) {
          cur = table(d + 1, 'explicit');
          have.push(cur);
        } else bad(`"${clip(last)}" is already defined.`);
      } else if (have === undefined) {
        const next = table(d, 'explicit');
        cur.set(last, next);
        cur = next;
      } else if (isTable(have) && kind.get(have) === 'implicit') {
        kind.set(have, 'explicit');
        cur = have;
      } else bad(`The table "${clip(path.join('.'))}" is defined twice.`);
    } else pair(cur);
    eol();
  }
}
