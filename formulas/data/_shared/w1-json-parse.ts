// A strict RFC 8259 parser that keeps literals, key order, and positions.

export type Leaf = { t: 's' | 'n' | 'l'; raw: string; v: string; at: number };
export type Arr = { t: 'a'; items: Node[]; at: number };
export type Obj = {
  t: 'o';
  keys: string[];
  raws: string[];
  keyAt: number[];
  vals: Node[];
  at: number;
};
export type Node = Leaf | Arr | Obj;

export class JsonError {
  constructor(
    public message: string,
    public at: number,
    public deep = false,
  ) {}
}

const ESC: Record<string, string> = {
  '"': '"',
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};
const HEX = /^[0-9a-fA-F]{4}$/;

function describe(s: string, i: number): string {
  if (i >= s.length) return 'the end of the text';
  const c = s.charCodeAt(i);
  if (c < 32 || c === 0x7f || c === 0xa0 || c === 0xfeff || (c >= 0xd800 && c <= 0xdfff))
    return `U+${c.toString(16).toUpperCase().padStart(4, '0')}`;
  return `"${s[i]}"`;
}

/** Parses one JSON text. Throws a JsonError. `lone` hears of unpaired surrogate escapes. */
export function parseJson(
  s: string,
  maxDepth: number,
  lone?: (at: number) => void,
): { root: Node; depth: number; count: number } {
  const n = s.length;
  let i = 0;
  let deepest = 0;
  let count = 0;
  const fail = (m: string, at = i): never => {
    throw new JsonError(m, at);
  };
  const ws = () => {
    while (i < n) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 10 || c === 13 || c === 9) i++;
      else break;
    }
  };
  const digit = (c: number) => c >= 48 && c <= 57;

  const str = (): string => {
    i++;
    let start = i;
    let out = '';
    let high = -1;
    for (;;) {
      if (i >= n) fail('This string is never closed.');
      const c = s.charCodeAt(i);
      if (c === 34) {
        if (high >= 0) lone?.(high);
        out += s.slice(start, i);
        i++;
        return out;
      }
      if (c < 32)
        fail(
          c === 10 || c === 13
            ? 'Line break inside a string. Close the string or write \\n.'
            : `Control character ${describe(s, i)} inside a string must be escaped.`,
        );
      if (c !== 92) {
        if (high >= 0) {
          lone?.(high);
          high = -1;
        }
        i++;
        continue;
      }
      out += s.slice(start, i);
      const e = s[i + 1];
      if (e === 'u') {
        const h = s.slice(i + 2, i + 6);
        if (!HEX.test(h)) fail('\\u needs four hexadecimal digits.');
        const u = Number.parseInt(h, 16);
        if (lone) {
          const low = u >= 0xdc00 && u <= 0xdfff;
          if (high >= 0 && !low) lone(high);
          if (low && high < 0) lone(i);
          high = u >= 0xd800 && u <= 0xdbff ? i : -1;
        }
        out += String.fromCharCode(u);
        i += 6;
      } else {
        if (e === undefined || !Object.hasOwn(ESC, e)) fail('Unknown escape in a string.');
        if (high >= 0) {
          lone?.(high);
          high = -1;
        }
        out += ESC[e];
        i += 2;
      }
      start = i;
    }
  };

  const num = (): Leaf => {
    const at = i;
    if (s.charCodeAt(i) === 45) i++;
    let c = s.charCodeAt(i);
    if (!digit(c)) fail('A minus sign must be followed by a digit.');
    if (c === 48) {
      i++;
      if (digit(s.charCodeAt(i))) fail('Numbers cannot have leading zeros.');
    } else while (digit(s.charCodeAt(++i)));
    if (s.charCodeAt(i) === 46) {
      i++;
      if (!digit(s.charCodeAt(i))) fail('A decimal point must be followed by a digit.');
      while (digit(s.charCodeAt(++i)));
    }
    c = s.charCodeAt(i);
    if (c === 101 || c === 69) {
      i++;
      c = s.charCodeAt(i);
      if (c === 43 || c === 45) i++;
      if (!digit(s.charCodeAt(i))) fail('An exponent needs digits.');
      while (digit(s.charCodeAt(++i)));
    }
    const raw = s.slice(at, i);
    return { t: 'n', raw, v: raw, at };
  };

  const value = (depth: number): Node => {
    ws();
    count++;
    const at = i;
    const c = s.charCodeAt(i);
    if (c === 34) {
      const v = str();
      return { t: 's', raw: s.slice(at, i), v, at };
    }
    if (c === 123 || c === 91) {
      if (depth >= maxDepth)
        throw new JsonError(`Nesting goes deeper than ${maxDepth} levels.`, at, true);
      if (depth >= deepest) deepest = depth + 1;
      i++;
      ws();
      if (c === 91) {
        const items: Node[] = [];
        if (s.charCodeAt(i) === 93) {
          i++;
          return { t: 'a', items, at };
        }
        for (;;) {
          items.push(value(depth + 1));
          ws();
          const d = s.charCodeAt(i);
          if (d === 93) break;
          if (d !== 44) fail(`Expected "," or "]" but found ${describe(s, i)}.`);
          i++;
          ws();
          if (s.charCodeAt(i) === 93) fail('Trailing comma before "]".');
        }
        i++;
        return { t: 'a', items, at };
      }
      const o: Obj = { t: 'o', keys: [], raws: [], keyAt: [], vals: [], at };
      if (s.charCodeAt(i) === 125) {
        i++;
        return o;
      }
      for (;;) {
        const k = i;
        if (s.charCodeAt(i) !== 34)
          fail(`Expected a key in double quotes but found ${describe(s, i)}.`);
        o.keys.push(str());
        o.raws.push(s.slice(k, i));
        o.keyAt.push(k);
        ws();
        if (s.charCodeAt(i) !== 58) fail(`Expected ":" after the key but found ${describe(s, i)}.`);
        i++;
        o.vals.push(value(depth + 1));
        ws();
        const d = s.charCodeAt(i);
        if (d === 125) break;
        if (d !== 44) fail(`Expected "," or "}" but found ${describe(s, i)}.`);
        i++;
        ws();
        if (s.charCodeAt(i) === 125) fail('Trailing comma before "}".');
      }
      i++;
      return o;
    }
    if (c === 45 || digit(c)) return num();
    const word = c === 116 ? 'true' : c === 102 ? 'false' : c === 110 ? 'null' : '';
    if (word && s.startsWith(word, i)) {
      i += word.length;
      return { t: 'l', raw: word, v: word, at };
    }
    if (c === 39) fail('Strings need double quotes.');
    if (c === 47) fail('JSON does not allow comments.');
    if (c === 0xfeff) fail('A byte order mark (U+FEFF) is not allowed.');
    if (i >= n) fail('Expected a value but the text ended.');
    return fail(`Expected a value but found ${describe(s, i)}.`);
  };

  const root = value(0);
  ws();
  if (i < n) fail(`Unexpected ${describe(s, i)} after the end of the JSON value.`);
  return { root, depth: deepest, count };
}

/** 1-based line and column. Columns count code points; CRLF, LF, and CR end lines. */
export function locator(s: string): (at: number) => [number, number] {
  const starts = [0];
  // Positions of the second half of each surrogate pair.
  const tails: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 10 || (c === 13 && s.charCodeAt(i + 1) !== 10)) starts.push(i + 1);
    else if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) tails.push(++i);
    }
  }
  // How many entries of a sorted list are at most `x`.
  const upTo = (xs: number[], x: number) => {
    let lo = 0;
    let hi = xs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return (at) => {
    const line = upTo(starts, at);
    const from = starts[line - 1];
    const pairs = tails.length ? upTo(tails, at - 1) - upTo(tails, from) : 0;
    return [line, at - from + 1 - pairs];
  };
}

/** Sign, significant digits, and decimal exponent of a JSON number literal. */
function decimal(raw: string): { neg: boolean; digits: string; exp: number } {
  let t = raw;
  const neg = t[0] === '-';
  if (neg) t = t.slice(1);
  let exp = 0;
  const e = t.search(/[eE]/);
  if (e >= 0) {
    exp = Math.max(-1e9, Math.min(1e9, Number(t.slice(e + 1))));
    t = t.slice(0, e);
  }
  const dot = t.indexOf('.');
  if (dot >= 0) {
    exp -= t.length - dot - 1;
    t = t.slice(0, dot) + t.slice(dot + 1);
  }
  let a = 0;
  let b = t.length;
  while (a < b && t.charCodeAt(a) === 48) a++;
  while (b > a && t.charCodeAt(b - 1) === 48) {
    b--;
    exp++;
  }
  return a === b ? { neg: false, digits: '', exp: 0 } : { neg, digits: t.slice(a, b), exp };
}

export type NumberIssue = { kind: 'range' | 'integer' | 'precision'; read: string };

/**
 * What reading a JSON number literal as a double costs: 'range' when it overflows or
 * underflows to zero, 'integer' for a whole number beyond ±(2^53 − 1), 'precision' when
 * the shortest round-trip form has a different decimal value.
 */
export function numberIssue(raw: string): NumberIssue | null {
  if (raw.length <= 15 && !/[eE]/.test(raw)) return null;
  const x = Number(raw);
  if (!Number.isFinite(x)) return { kind: 'range', read: x > 0 ? 'Infinity' : '-Infinity' };
  const read = String(x);
  if (read === raw && Math.abs(x) <= Number.MAX_SAFE_INTEGER) return null;
  const a = decimal(raw);
  if (x === 0) return a.digits ? { kind: 'range', read: '0' } : null;
  if (a.exp >= 0 && Math.abs(x) > Number.MAX_SAFE_INTEGER) return { kind: 'integer', read };
  const b = decimal(read);
  return a.digits === b.digits && a.exp === b.exp ? null : { kind: 'precision', read };
}
