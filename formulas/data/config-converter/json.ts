import { type Ctx, clip, decimal, fail, lineAt, type Node, put, type Table } from './tree';

const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

export function parseJson(s: string, ctx: Ctx): Node {
  let i = 0;
  const bad = (m: string): never => fail(m, lineAt(s, i));
  const ws = () => {
    for (;;) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 10 || c === 13 || c === 9) i++;
      else return;
    }
  };
  const str = (): string => {
    const from = i++;
    let esc = false;
    for (;;) {
      const c = s.charCodeAt(i);
      if (c === 34) break;
      if (Number.isNaN(c)) bad('A string never closes.');
      if (c < 32) bad('A string holds a raw line break or control character.');
      if (c === 92) {
        esc = true;
        i++;
      }
      i++;
    }
    i++;
    const raw = s.slice(from, i);
    if (!esc) return raw.slice(1, -1);
    let out: string;
    try {
      out = JSON.parse(raw);
    } catch {
      return bad('Invalid escape sequence in a string.');
    }
    if (/[\ud800-\udbff](?![\udc00-\udfff])|(?:^|[^\ud800-\udbff])[\udc00-\udfff]/.test(out))
      bad('A string holds an unpaired surrogate escape.');
    return out;
  };
  const value = (depth: number): Node => {
    ws();
    ctx.count(depth);
    const c = s[i];
    if (c === '"') return str();
    if (c === '{') {
      i++;
      const t: Table = new Map();
      ws();
      if (s[i] === '}') {
        i++;
        return t;
      }
      for (;;) {
        ws();
        if (s[i] !== '"') bad('Expected a quoted key.');
        const k = str();
        ws();
        if (s[i++] !== ':') bad('Expected ":" after a key.');
        const v = value(depth + 1);
        if (t.has(k)) put(t, k, v, lineAt(s, i));
        else t.set(k, v);
        ws();
        if (s[i] === ',') i++;
        else if (s[i] === '}') {
          i++;
          return t;
        } else bad('Expected "," or "}".');
      }
    }
    if (c === '[') {
      i++;
      const a: Node[] = [];
      ws();
      if (s[i] === ']') {
        i++;
        return a;
      }
      for (;;) {
        a.push(value(depth + 1));
        ws();
        if (s[i] === ',') i++;
        else if (s[i] === ']') {
          i++;
          return a;
        } else bad('Expected "," or "]".');
      }
    }
    for (const [w, v] of WORDS)
      if (s.startsWith(w, i)) {
        i += w.length;
        return v;
      }
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(s);
    if (!m)
      return bad(
        i >= s.length ? 'The JSON ends too early.' : `Unexpected "${clip(s.slice(i, i + 12))}".`,
      );
    i += m[0].length;
    return decimal(m[0], () => lineAt(s, i));
  };
  const v = value(0);
  ws();
  if (i < s.length) bad('Unexpected text after the end of the JSON.');
  return v;
}

const WORDS: [string, Node][] = [
  ['true', true],
  ['false', false],
  ['null', null],
];
