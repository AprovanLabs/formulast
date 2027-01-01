// RFC 9535 JSONPath: parser, type checker, and evaluator.
import { type Json, refuse } from 'formulast';
import {
  clip,
  codePoints,
  Dict,
  equal,
  has,
  isObj,
  meter,
  type Spend,
} from '../_shared/w1-json-core';
import { BadPattern, compileRegex, type Matcher } from '../_shared/w1-json-regex';

export type PathNode = { v: Json; up: PathNode | null; k: string | number };
type Val = Json | undefined; // undefined is Nothing
type Test = (cur: Json) => boolean;
type Get = (cur: Json) => Val;
type Sel =
  | { k: 'name'; name: string }
  | { k: 'idx'; i: number }
  | { k: 'all' }
  | { k: 'slice'; a: number | null; b: number | null; s: number }
  | { k: 'filter'; t: Test };
type Seg = { deep: boolean; sels: Sel[]; tight: boolean };
type Query = { root: boolean; segs: Seg[]; single: boolean; cache?: PathNode[] };
type Term =
  { k: 'lit'; v: Json } | { k: 'q'; q: Query } | { k: 'fn'; name: string; get?: Get; test?: Test };

const ESC: Record<string, string> = {
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  '/': '/',
  '\\': '\\',
};
const SHORT: Record<number, string> = { 8: '\\b', 9: '\\t', 10: '\\n', 12: '\\f', 13: '\\r' };
const SIGS: Record<string, string> = {
  length: 'v',
  count: 'n',
  match: 'vv',
  search: 'vv',
  value: 'n',
};
const NUM = /(?:0|-?[1-9]\d*|-0)(?:\.\d+)?(?:[eE][-+]?\d+)?/y;
const INT = /0|-?[1-9]\d*/y;
const FN = /[a-z][a-z0-9_]*/y;

export function step(k: string | number): string {
  if (typeof k === 'number') return `[${k}]`;
  let out = "['";
  for (let i = 0; i < k.length; i++) {
    const c = k.charCodeAt(i);
    if (c === 39 || c === 92) out += `\\${k[i]}`;
    else if (c < 32) out += SHORT[c] ?? `\\u00${c.toString(16).padStart(2, '0')}`;
    else out += k[i];
  }
  return `${out}']`;
}

export function pathOf(n: PathNode): string {
  const parts: string[] = [];
  for (let p: PathNode | null = n; p?.up; p = p.up) parts.push(step(p.k));
  return `$${parts.reverse().join('')}`;
}

/** Orders strings by code point. */
const SURR = /[\uD800-\uDFFF]/;
function less(a: string, b: string, spend: Spend): boolean {
  if (!SURR.test(a) && !SURR.test(b)) {
    spend(a.length >> 3);
    return a < b;
  }
  spend(a.length >> 1);
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    let x = a.charCodeAt(i);
    let y = b.charCodeAt(i);
    if (x !== y) {
      if (x >= 0xd800) x += x < 0xe000 ? 0x2000 : -0x800;
      if (y >= 0xd800) y += y < 0xe000 ? 0x2000 : -0x800;
      return x < y;
    }
  }
  return a.length < b.length;
}

export function runQuery(src: string, doc: Json, field: string) {
  let i = 0;
  let depth = 0;
  const notes = new Dict<true>();
  const spend: Spend = meter(
    50000,
    'This query takes more than 50,000 work steps on this document. Narrow it or use a smaller document.',
    field,
  );
  const fail = (m: string, at = i): never =>
    refuse(`JSONPath error at character ${at + 1}: ${m}`, field);
  const peek = () => src[i];
  const ws = () => {
    while (i < src.length) {
      const c = src.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
  };
  const eat = (t: string) => {
    if (src.startsWith(t, i)) {
      i += t.length;
      return true;
    }
    return false;
  };
  const need = (t: string) => {
    if (!eat(t)) fail(`expected "${t}".`);
  };
  const scan = (re: RegExp) => {
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) return null;
    i += m[0].length;
    return m[0];
  };
  const enter = () => {
    if (++depth > 40) fail('the query is nested too deeply.');
  };

  // ---- evaluation ----
  const kids = (n: PathNode, out: (c: PathNode) => void) => {
    const v = n.v;
    if (Array.isArray(v)) {
      spend(v.length);
      for (let j = 0; j < v.length; j++) out({ v: v[j], up: n, k: j });
    } else if (isObj(v)) {
      const ks = Object.keys(v);
      spend(ks.length);
      for (const k of ks) out({ v: v[k], up: n, k });
    }
  };
  const select = (n: PathNode, sels: Sel[], out: PathNode[]) => {
    const v = n.v;
    spend(1);
    if (typeof v !== 'object' || v === null) return;
    for (const s of sels) {
      spend(1);
      if (s.k === 'name') {
        if (isObj(v) && has(v, s.name)) out.push({ v: v[s.name], up: n, k: s.name });
      } else if (s.k === 'idx') {
        if (Array.isArray(v)) {
          const j = s.i < 0 ? v.length + s.i : s.i;
          if (j >= 0 && j < v.length) out.push({ v: v[j], up: n, k: j });
        }
      } else if (s.k === 'all') kids(n, (c) => out.push(c));
      else if (s.k === 'filter')
        kids(n, (c) => {
          if (s.t(c.v)) out.push(c);
        });
      else if (Array.isArray(v) && s.s !== 0) {
        const len = v.length;
        const norm = (j: number) => (j >= 0 ? j : len + j);
        if (s.s > 0) {
          const lo = Math.min(Math.max(norm(s.a ?? 0), 0), len);
          const hi = Math.min(Math.max(norm(s.b ?? len), 0), len);
          let j = lo;
          while (j < hi) {
            spend(1);
            out.push({ v: v[j], up: n, k: j });
            j += s.s;
          }
        } else {
          const hi = Math.min(Math.max(norm(s.a ?? len - 1), -1), len - 1);
          const lo = Math.min(Math.max(norm(s.b ?? -len - 1), -1), len - 1);
          let j = hi;
          while (j > lo) {
            spend(1);
            out.push({ v: v[j], up: n, k: j });
            j += s.s;
          }
        }
      }
    }
  };
  const descend = (n: PathNode, sels: Sel[], out: PathNode[]) => {
    if (typeof n.v !== 'object' || n.v === null) return;
    select(n, sels, out);
    kids(n, (c) => descend(c, sels, out));
  };
  const top: PathNode = { v: doc, up: null, k: '' };
  const nodes = (q: Query, cur: Json): PathNode[] => {
    if (q.cache) return q.cache;
    let list: PathNode[] = [q.root ? top : { v: cur, up: null, k: '' }];
    for (const g of q.segs) {
      const out: PathNode[] = [];
      for (const n of list) (g.deep ? descend : select)(n, g.sels, out);
      list = out;
      if (!list.length) break;
    }
    if (q.root) q.cache = list;
    return list;
  };
  const single = (q: Query, cur: Json): Val => {
    let v: Json = q.root ? doc : cur;
    spend(1 + (q.segs.length >> 2));
    for (const g of q.segs) {
      const s = g.sels[0];
      if (s.k === 'name') {
        if (!isObj(v) || !has(v, s.name)) return undefined;
        v = v[s.name];
      } else if (s.k === 'idx') {
        if (!Array.isArray(v)) return undefined;
        const j = s.i < 0 ? v.length + s.i : s.i;
        if (j < 0 || j >= v.length) return undefined;
        v = v[j];
      }
    }
    return v;
  };
  const eq = (a: Val, b: Val) => {
    if (a === undefined || b === undefined) return a === b;
    if (typeof a === 'string' && typeof b === 'string') spend(a.length >> 5);
    return equal(a, b, spend);
  };
  const lt = (a: Val, b: Val) => {
    if (typeof a === 'number' && typeof b === 'number') return a < b;
    if (typeof a === 'string' && typeof b === 'string') {
      return less(a, b, spend);
    }
    return false;
  };
  const patterns = new Dict<Matcher | null>();
  const pattern = (p: string): Matcher | null => {
    let m = patterns.get(p);
    if (m === undefined) {
      spend(20 + p.length * 3);
      try {
        m = compileRegex(p, 'iregexp', spend);
      } catch (e) {
        if (!(e instanceof BadPattern)) throw e;
        m = null;
        if (notes.size < 3)
          notes.set(
            `"${clip(p, 40)}" is not a valid I-Regexp (${e.message.replace(/\.$/, '')}), so it matches nothing.`,
            true,
          );
      }
      patterns.set(p, m);
    }
    return m;
  };

  // ---- parsing ----
  const hex4 = () => {
    const h = src.slice(i, i + 4);
    if (!/^[0-9a-fA-F]{4}$/.test(h)) fail('\\u needs four hexadecimal digits.');
    i += 4;
    return Number.parseInt(h, 16);
  };
  const str = (): string => {
    const q = src[i++];
    let out = '';
    for (;;) {
      if (i >= src.length) fail('this string is never closed.');
      const c = src.charCodeAt(i);
      const s = src[i];
      if (s === q) {
        i++;
        return out;
      }
      if (c < 32) fail('control characters in strings must be escaped.');
      if (s === '\\') {
        i++;
        const e = src[i++];
        if (e === 'u') {
          const u = hex4();
          out += String.fromCharCode(u);
          if (u >= 0xdc00 && u <= 0xdfff) fail('unpaired surrogate escape.');
          if (u >= 0xd800 && u <= 0xdbff) {
            if (!eat('\\u')) fail('unpaired surrogate escape.');
            const w = hex4();
            if (w < 0xdc00 || w > 0xdfff) fail('unpaired surrogate escape.');
            out += String.fromCharCode(w);
          }
        } else if (e === q) out += q;
        else if (e !== undefined && has(ESC, e)) out += ESC[e];
        else fail('unsupported escape in a string.', i - 2);
        continue;
      }
      if (c >= 0xd800 && c <= 0xdfff) {
        const d = src.charCodeAt(i + 1);
        if (c > 0xdbff || !(d >= 0xdc00 && d <= 0xdfff)) fail('unpaired surrogate.');
        out += s + src[i + 1];
        i += 2;
        continue;
      }
      out += s;
      i++;
    }
  };
  const nameLen = (first: boolean) => {
    const c = src.charCodeAt(i);
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95) return 1;
    if (!first && c >= 48 && c <= 57) return 1;
    if (c >= 0xd800 && c <= 0xdfff) {
      const d = src.charCodeAt(i + 1);
      return c <= 0xdbff && d >= 0xdc00 && d <= 0xdfff ? 2 : 0;
    }
    return c >= 0x80 ? 1 : 0;
  };
  const short = (): Sel => {
    if (eat('*')) return { k: 'all' };
    const at = i;
    let n = nameLen(true);
    if (!n) fail('expected a member name or "*" after the dot. Use [\'…\'] for other names.');
    while (n) {
      i += n;
      n = nameLen(false);
    }
    return { k: 'name', name: src.slice(at, i) };
  };
  const int = (): number | null => {
    const at = i;
    const t = scan(INT);
    if (t === null) return null;
    const n = Number(t);
    if (!Number.isSafeInteger(n)) fail('indexes must lie within ±(2^53 − 1).', at);
    return n;
  };
  const selector = (): Sel => {
    const c = peek();
    if (c === "'" || c === '"') return { k: 'name', name: str() };
    if (eat('*')) return { k: 'all' };
    if (eat('?')) {
      ws();
      return { k: 'filter', t: or() };
    }
    if (c === '(') fail('script expressions are not part of RFC 9535.');
    const a = int();
    const mark = i;
    ws();
    if (!eat(':')) {
      if (a === null)
        fail('expected a selector: a quoted name, an index, a slice, "*", or "?".', mark);
      i = mark;
      return { k: 'idx', i: a! };
    }
    ws();
    const b = int();
    ws();
    let s = 1;
    if (eat(':')) {
      ws();
      s = int() ?? 1;
    }
    return { k: 'slice', a, b, s };
  };
  const query = (): Query => {
    const root = src[i++] === '$';
    const segs: Seg[] = [];
    let one = true;
    for (;;) {
      const mark = i;
      ws();
      let g: Seg;
      if (eat('..')) {
        if (peek() === '[') g = brackets(true);
        else g = { deep: true, sels: [short()], tight: false };
      } else if (eat('.')) g = { deep: false, sels: [short()], tight: true };
      else if (peek() === '[') g = brackets(false);
      else {
        i = mark;
        break;
      }
      const s = g.sels[0];
      if (!g.tight || (s.k !== 'name' && s.k !== 'idx')) one = false;
      segs.push(g);
    }
    return { root, segs, single: one };
  };
  const brackets = (deep: boolean): Seg => {
    enter();
    const at = ++i;
    ws();
    const sels = [selector()];
    const end = i;
    ws();
    while (eat(',')) {
      ws();
      sels.push(selector());
      ws();
    }
    need(']');
    depth--;
    const inner = src.slice(at, end);
    return {
      deep,
      sels,
      tight: !deep && sels.length === 1 && end === i - 1 && !/^[ \t\r\n]/.test(inner),
    };
  };

  const value = (t: Term, at: number): Get => {
    if (t.k === 'lit') return () => t.v;
    if (t.k === 'q') {
      if (!t.q.single)
        fail(
          'only a singular query (names and indexes, no spaces inside brackets) can be used as a value. Wrap others in value().',
          at,
        );
      return (c) => single(t.q, c);
    }
    if (!t.get) return fail(`${t.name}() returns true or false and cannot be used as a value.`, at);
    return t.get;
  };
  const truth = (t: Term, at: number): Test => {
    if (t.k === 'lit')
      return fail('a literal alone is not a condition; compare it with something.', at);
    if (t.k === 'q')
      return t.q.single ? (c) => single(t.q, c) !== undefined : (c) => nodes(t.q, c).length > 0;
    if (!t.test) return fail(`${t.name}() returns a value; compare it with something.`, at);
    return t.test;
  };

  const call = (name: string, at: number): Term => {
    if (!has(SIGS, name))
      fail(
        `unknown function "${clip(name, 30)}". Supported: length, count, match, search, value.`,
        at,
      );
    enter();
    need('(');
    ws();
    const args: [Term, number][] = [];
    if (peek() !== ')') {
      for (;;) {
        const p = i;
        args.push([term(), p]);
        ws();
        if (!eat(',')) break;
        ws();
      }
    }
    need(')');
    depth--;
    const sig = SIGS[name];
    if (args.length !== sig.length)
      fail(`${name}() takes ${sig.length} argument${sig.length > 1 ? 's' : ''}.`, at);
    if (sig === 'n') {
      const [t, p] = args[0];
      if (t.k !== 'q') return fail(`${name}() needs a query as its argument.`, p);
      const q = t.q;
      return {
        k: 'fn',
        name,
        get:
          name === 'count'
            ? (c) => nodes(q, c).length
            : (c) => {
                const l = nodes(q, c);
                return l.length === 1 ? l[0].v : undefined;
              },
      };
    }
    const a = value(args[0][0], args[0][1]);
    if (name === 'length')
      return {
        k: 'fn',
        name,
        get: (c) => {
          const v = a(c);
          if (typeof v === 'string') {
            spend(v.length >> 1);
            return codePoints(v);
          }
          if (Array.isArray(v)) return v.length;
          if (!isObj(v)) return undefined;
          const n = Object.keys(v).length;
          spend(n >> 2);
          return n;
        },
      };
    const b = value(args[1][0], args[1][1]);
    const lit = args[1][0];
    if (lit.k === 'lit' && typeof lit.v === 'string') pattern(lit.v);
    const whole = name === 'match';
    return {
      k: 'fn',
      name,
      test: (c) => {
        const s = a(c);
        if (typeof s !== 'string') return false;
        const p = b(c);
        if (typeof p !== 'string') return false;
        const m = pattern(p);
        return m ? m(s, whole, spend) : false;
      },
    };
  };

  const term = (): Term => {
    const c = peek();
    const at = i;
    if (c === '@' || c === '$') return { k: 'q', q: query() };
    if (c === "'" || c === '"') return { k: 'lit', v: str() };
    if (c === '-' || (c >= '0' && c <= '9')) {
      const t = scan(NUM);
      if (t === null) return fail('malformed number.');
      const v = Number(t);
      if (!Number.isFinite(v)) fail('this number is outside the 64-bit float range.', at);
      return { k: 'lit', v };
    }
    const w = scan(FN);
    if (w === null) return fail('expected a query, a literal, or a function.');
    if (peek() === '(') return call(w, at);
    if (w === 'true') return { k: 'lit', v: true };
    if (w === 'false') return { k: 'lit', v: false };
    if (w === 'null') return { k: 'lit', v: null };
    return fail(`unexpected "${clip(w, 30)}". Quote strings and start paths with @ or $.`, at);
  };

  const basic = (): Test => {
    const at = i;
    let neg = false;
    if (peek() === '!' && src[i + 1] !== '=') {
      neg = true;
      i++;
      ws();
    }
    let t: Test;
    if (eat('(')) {
      enter();
      ws();
      t = or();
      ws();
      need(')');
      depth--;
    } else {
      const p = i;
      const l = term();
      const mark = i;
      ws();
      const op = ['==', '!=', '<=', '>=', '<', '>'].find((o) => src.startsWith(o, i));
      if (op) {
        if (neg) fail('"!" cannot negate a comparison directly; wrap it in parentheses.', at);
        i += op.length;
        ws();
        const a = value(l, p);
        const r = i;
        const b = value(term(), r);
        if (op === '==') return (c) => eq(a(c), b(c));
        if (op === '!=') return (c) => !eq(a(c), b(c));
        if (op === '<') return (c) => lt(a(c), b(c));
        if (op === '>') return (c) => lt(b(c), a(c));
        if (op === '<=')
          return (c) => {
            const x = a(c);
            const y = b(c);
            return lt(x, y) || eq(x, y);
          };
        return (c) => {
          const x = a(c);
          const y = b(c);
          return lt(y, x) || eq(x, y);
        };
      }
      i = mark;
      t = truth(l, p);
    }
    const inner = t;
    return neg ? (c) => !inner(c) : inner;
  };
  const and = (): Test => {
    const ts = [basic()];
    for (;;) {
      const mark = i;
      ws();
      if (!eat('&&')) {
        i = mark;
        break;
      }
      ws();
      ts.push(basic());
    }
    if (ts.length === 1) return ts[0];
    return (c) => {
      spend(ts.length);
      for (const t of ts) if (!t(c)) return false;
      return true;
    };
  };
  const or = (): Test => {
    const ts = [and()];
    for (;;) {
      const mark = i;
      ws();
      if (!eat('||')) {
        i = mark;
        break;
      }
      ws();
      ts.push(and());
    }
    if (ts.length === 1) return ts[0];
    return (c) => {
      spend(ts.length);
      for (const t of ts) if (t(c)) return true;
      return false;
    };
  };

  if (peek() !== '$') fail('a JSONPath query starts with "$".');
  const q = query();
  if (i < src.length)
    fail(
      /^[ \t\r\n]/.test(src[i])
        ? 'trailing whitespace is not allowed.'
        : `unexpected "${clip(src.slice(i), 12)}".`,
    );
  const found = nodes(q, doc);
  return { found, notes: notes.keys() };
}
