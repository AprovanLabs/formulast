// A backtracking-free regular expression matcher (Thompson NFA) with a work meter.
// 'iregexp' follows RFC 9485; 'ecma' is a subset of ECMAScript patterns with the u flag.
import { refuse } from 'formulast';
import type { Spend } from './w1-json-core';

export type Dialect = 'iregexp' | 'ecma';
type Test = (c: number) => boolean;
type Ast =
  | { k: 'c'; t: Test }
  | { k: 'a'; op: number }
  | { k: 'cat' | 'alt'; xs: Ast[] }
  | { k: 'rep'; x: Ast; lo: number; hi: number };

/** The pattern is outside the dialect. */
export class BadPattern {
  constructor(public message: string) {}
}

const MAX_LEN = 500;
const MAX_PROG = 1500;
const CHAR = 0;
const SPLIT = 1;
const JMP = 2;
const DONE = 3;
const BOL = 4;
const EOL = 5;
const WB = 6;
const NWB = 7;

const CATS = /^(L[lmotu]?|M[cen]?|N[dlo]?|P[cdefios]?|Z[lps]?|S[ckmo]?|C[cfno]?)$/;
const ALIAS: Record<string, string> = {
  Letter: 'L',
  Number: 'N',
  digit: 'Nd',
  Decimal_Number: 'Nd',
  Mark: 'M',
  Punctuation: 'P',
  Separator: 'Z',
  Symbol: 'S',
  Uppercase_Letter: 'Lu',
  Lowercase_Letter: 'Ll',
};
const catCache: Record<string, Test> = {};
function category(name: string): Test {
  let t = catCache[name];
  if (!t) {
    const re = new RegExp(`\\p{${name}}`, 'u');
    const memo: Record<number, boolean> = {};
    t = (c) => {
      let r = memo[c];
      if (r === undefined) {
        r = re.test(String.fromCodePoint(c));
        memo[c] = r;
      }
      return r;
    };
    catCache[name] = t;
  }
  return t;
}

const isDigit = (c: number) => c >= 48 && c <= 57;
const isWord = (c: number) =>
  isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const isSpace = (c: number) =>
  c === 32 ||
  (c >= 9 && c <= 13) ||
  c === 0xa0 ||
  c === 0x1680 ||
  (c >= 0x2000 && c <= 0x200a) ||
  c === 0x2028 ||
  c === 0x2029 ||
  c === 0x202f ||
  c === 0x205f ||
  c === 0x3000 ||
  c === 0xfeff;
const not =
  (t: Test): Test =>
  (c) =>
    !t(c);
const SHORT: Record<string, Test> = {
  d: isDigit,
  D: not(isDigit),
  w: isWord,
  W: not(isWord),
  s: isSpace,
  S: not(isSpace),
};
const CTRL: Record<string, number> = { n: 10, r: 13, t: 9 };
const CTRL_E: Record<string, number> = { n: 10, r: 13, t: 9, f: 12, v: 11 };
const own = (o: object, k: string) => Object.hasOwn(o, k);

function points(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.codePointAt(i)!;
    out.push(c);
    if (c > 0xffff) i++;
  }
  return out;
}

function parse(src: string, dialect: Dialect): Ast {
  const ecma = dialect === 'ecma';
  if (src.length > MAX_LEN) refuse(`A regular expression is longer than ${MAX_LEN} characters.`);
  const p = points(src);
  let i = 0;
  let depth = 0;
  const bad = (m: string): never => {
    throw new BadPattern(m);
  };
  const ch = (k = i) => (k < p.length ? String.fromCodePoint(p[k]) : '');
  const hex = (n: number) => {
    let h = '';
    for (let k = 0; k < n; k++) h += ch(i + k);
    if (!/^[0-9a-fA-F]+$/.test(h) || h.length !== n) bad('Malformed hexadecimal escape.');
    i += n;
    return Number.parseInt(h, 16);
  };

  // After a backslash: a code point or a class test.
  const escaped = (inClass: boolean): number | Test => {
    if (i >= p.length) bad('The pattern ends with a backslash.');
    const e = ch();
    const c = p[i++];
    if (e === 'p' || e === 'P') {
      if (ch() !== '{') bad(`\\${e} needs a category in braces, such as \\${e}{L}.`);
      let name = '';
      i++;
      while (i < p.length && ch() !== '}' && name.length < 40) name += ch(i++);
      if (ch() !== '}') bad('Unclosed \\p{…}.');
      i++;
      if (ecma) {
        name = name.replace(/^(gc|General_Category)=/, '');
        if (own(ALIAS, name)) name = ALIAS[name];
      }
      if (!CATS.test(name) && !(ecma && (name === 'Cs' || name === 'LC')))
        bad(`Unsupported Unicode property "${name}". Use a general category such as L or Nd.`);
      const t = category(name);
      return e === 'p' ? t : not(t);
    }
    if (!ecma) {
      if (own(CTRL, e)) return CTRL[e];
      if ('()*+-.?[\\]^{|}'.includes(e)) return c;
      return bad(`\\${e} is not part of I-Regexp.`);
    }
    if (own(CTRL_E, e)) return CTRL_E[e];
    if (own(SHORT, e)) return SHORT[e];
    if ('^$\\.*+?()[]{}|/'.includes(e) || (inClass && e === '-')) return c;
    if (inClass && e === 'b') return 8;
    if (e === '0' && !isDigit(p[i])) return 0;
    if (e === 'x') return hex(2);
    if (e === 'u') {
      if (ch() === '{') {
        i++;
        let h = '';
        while (/^[0-9a-fA-F]$/.test(ch()) && h.length < 7) h += ch(i++);
        if (!h || ch() !== '}') bad('Malformed \\u{…} escape.');
        i++;
        const v = Number.parseInt(h, 16);
        if (v > 0x10ffff) bad('\\u{…} escape is out of range.');
        return v;
      }
      const v = hex(4);
      if (v >= 0xd800 && v <= 0xdbff && ch() === '\\' && ch(i + 1) === 'u') {
        const save = i;
        i += 2;
        if (/^[dD][c-fC-F]/.test(ch() + ch(i + 1)))
          return 0x10000 + ((v - 0xd800) << 10) + (hex(4) - 0xdc00);
        i = save;
      }
      return v;
    }
    if (isDigit(c) || e === 'k') return bad('Backreferences are not supported.');
    return bad(`Unsupported escape \\${e}.`);
  };

  const cls = (): Test => {
    i++;
    let neg = false;
    if (ch() === '^') {
      neg = true;
      i++;
    }
    const ranges: number[] = [];
    const tests: Test[] = [];
    const one = (): number | Test => {
      const c = p[i];
      if (c === 92) {
        i++;
        return escaped(true);
      }
      if (!ecma) {
        if (c === 91) bad('"[" inside a character class must be escaped.');
        if (c === 45) bad('"-" inside a character class must be escaped.');
        if (c >= 0xd800 && c <= 0xdfff) bad('Lone surrogate in the pattern.');
      }
      i++;
      return c;
    };
    let first = true;
    for (;;) {
      if (i >= p.length) bad('Unclosed character class.');
      const c = p[i];
      if (c === 93) {
        if (first && !ecma) bad('Empty character class.');
        i++;
        break;
      }
      if (!ecma && c === 45 && (first || ch(i + 1) === ']')) {
        ranges.push(45, 45);
        i++;
        first = false;
        continue;
      }
      first = false;
      const a = one();
      if (ch() === '-' && i + 1 < p.length && ch(i + 1) !== ']') {
        i++;
        const b = one();
        if (typeof a !== 'number' || typeof b !== 'number')
          return bad('A range needs single characters.');
        if (b < a) bad('A character range is reversed.');
        ranges.push(a, b);
      } else if (typeof a === 'number') ranges.push(a, a);
      else tests.push(a);
    }
    if (ranges.length > 128 || tests.length > 16)
      refuse('A character class in a regular expression has too many entries.');
    const raw: Test = (c) => {
      for (let k = 0; k < ranges.length; k += 2)
        if (c >= ranges[k] && c <= ranges[k + 1]) return true;
      for (const f of tests) if (f(c)) return true;
      return false;
    };
    const t = neg ? not(raw) : raw;
    if (ranges.length <= 6 && !tests.length) return t;
    const memo: Record<number, boolean> = {};
    return (c) => {
      let r = memo[c];
      if (r === undefined) {
        r = t(c);
        memo[c] = r;
      }
      return r;
    };
  };

  const count = () => {
    let d = '';
    while (isDigit(p[i])) d += ch(i++);
    if (!d) bad('Malformed {n,m} quantifier.');
    return Number(d);
  };

  const atom = (): Ast => {
    const c = p[i];
    const e = ch();
    if (e === '(') {
      i++;
      if (++depth > 30) refuse('A regular expression nests groups too deeply.');
      if (ecma && ch() === '?') {
        i++;
        if (ch() === ':') i++;
        else if (ch() === '<' && ch(i + 1) !== '=' && ch(i + 1) !== '!') {
          i++;
          let name = '';
          while (i < p.length && ch() !== '>') name += ch(i++);
          if (ch() !== '>' || !/^[A-Za-z_$][\w$]*$/.test(name)) bad('Unsupported group name.');
          i++;
        } else bad('Lookahead, lookbehind, and inline flags are not supported.');
      }
      const x = alt();
      if (ch() !== ')') bad('Unclosed "(".');
      i++;
      depth--;
      return x;
    }
    if (e === '[') return { k: 'c', t: cls() };
    if (e === '.') {
      i++;
      return {
        k: 'c',
        t: ecma
          ? (d) => d !== 10 && d !== 13 && d !== 0x2028 && d !== 0x2029
          : (d) => d !== 10 && d !== 13,
      };
    }
    if ('*+?{'.includes(e)) bad(`Nothing to repeat before "${e}".`);
    if (e === ']' || e === '}') bad(`"${e}" must be escaped.`);
    i++;
    if (e === '\\') {
      if (ecma && (ch() === 'b' || ch() === 'B')) return { k: 'a', op: ch(i++) === 'b' ? WB : NWB };
      const x = escaped(false);
      return { k: 'c', t: typeof x === 'number' ? (d) => d === x : x };
    }
    if (ecma && e === '^') return { k: 'a', op: BOL };
    if (ecma && e === '$') return { k: 'a', op: EOL };
    if (!ecma && c >= 0xd800 && c <= 0xdfff) bad('Lone surrogate in the pattern.');
    return { k: 'c', t: (d) => d === c };
  };

  const cat = (): Ast => {
    const xs: Ast[] = [];
    while (i < p.length && p[i] !== 124 && p[i] !== 41) {
      const grouped = p[i] === 40;
      let x = atom();
      const q = ch();
      if (q && '*+?{'.includes(q)) {
        if (x.k === 'a' && !grouped) bad('An anchor cannot be repeated.');
        i++;
        let lo = 0;
        let hi = Number.POSITIVE_INFINITY;
        if (q === '+') lo = 1;
        else if (q === '?') hi = 1;
        else if (q === '{') {
          lo = hi = count();
          if (ch() === ',') {
            i++;
            hi = ch() === '}' ? Number.POSITIVE_INFINITY : count();
          }
          if (ch() !== '}') bad('Malformed {n,m} quantifier.');
          i++;
          if (hi < lo) bad('A {n,m} quantifier is reversed.');
        }
        if (ecma && ch() === '?') i++;
        x = { k: 'rep', x, lo, hi };
      }
      xs.push(x);
    }
    return xs.length === 1 ? xs[0] : { k: 'cat', xs };
  };

  const alt = (): Ast => {
    const xs = [cat()];
    while (p[i] === 124) {
      i++;
      xs.push(cat());
    }
    return xs.length === 1 ? xs[0] : { k: 'alt', xs };
  };

  const root = alt();
  if (i < p.length) bad('Unmatched ")".');
  return root;
}

export type Matcher = (s: string, whole: boolean, spend: Spend) => boolean;

/** Compiles a pattern. Throws BadPattern when it is outside the dialect. */
export function compileRegex(src: string, dialect: Dialect, cost?: Spend): Matcher {
  const ast = parse(src, dialect);
  const op: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  const tests: (Test | null)[] = [];
  const tooBig = () =>
    refuse('A regular expression is too large once its repetitions are expanded.');
  const emit = (o: number, a = 0, t: Test | null = null) => {
    if (op.length >= MAX_PROG) tooBig();
    if (cost) cost(2);
    op.push(o);
    x.push(a);
    y.push(0);
    tests.push(t);
    return op.length - 1;
  };
  let expansions = 0;
  const gen = (n: Ast): void => {
    if (++expansions > 5000) tooBig();
    if (cost) cost(1);
    if (n.k === 'c') emit(CHAR, 0, n.t);
    else if (n.k === 'a') emit(n.op);
    else if (n.k === 'cat') for (const m of n.xs) gen(m);
    else if (n.k === 'alt') {
      const jumps: number[] = [];
      for (let k = 0; k < n.xs.length - 1; k++) {
        const s = emit(SPLIT);
        x[s] = s + 1;
        gen(n.xs[k]);
        jumps.push(emit(JMP));
        y[s] = op.length;
      }
      gen(n.xs[n.xs.length - 1]);
      for (const j of jumps) x[j] = op.length;
    } else if (n.k === 'rep') {
      if (n.lo > MAX_PROG || (n.hi !== Number.POSITIVE_INFINITY && n.hi > MAX_PROG)) tooBig();
      for (let k = 0; k < n.lo; k++) gen(n.x);
      if (n.hi === Number.POSITIVE_INFINITY) {
        const s = emit(SPLIT);
        x[s] = s + 1;
        gen(n.x);
        emit(JMP, s);
        y[s] = op.length;
      } else {
        const splits: number[] = [];
        for (let k = n.lo; k < n.hi; k++) {
          const s = emit(SPLIT);
          x[s] = s + 1;
          splits.push(s);
          gen(n.x);
        }
        for (const s of splits) y[s] = op.length;
      }
    }
  };
  gen(ast);
  emit(DONE);
  const size = op.length;
  const mark = new Int32Array(size);
  let gen0 = 0;

  return (s, whole, spend) => {
    const cs = points(s);
    const len = cs.length;
    spend(1 + (len >> 3));
    let cur: number[] = [];
    let next: number[] = [];
    let hit = false;
    const stack: number[] = [];
    const add = (list: number[], pc: number, at: number) => {
      stack.push(pc);
      while (stack.length) {
        const k = stack.pop()!;
        if (mark[k] === gen0) continue;
        mark[k] = gen0;
        spend(1);
        switch (op[k]) {
          case CHAR:
            list.push(k);
            break;
          case DONE:
            hit = true;
            break;
          case JMP:
            stack.push(x[k]);
            break;
          case SPLIT:
            stack.push(y[k], x[k]);
            break;
          case BOL:
            if (at === 0) stack.push(k + 1);
            break;
          case EOL:
            if (at === len) stack.push(k + 1);
            break;
          default: {
            const edge = (at > 0 && isWord(cs[at - 1])) !== (at < len && isWord(cs[at]));
            if (edge === (op[k] === WB)) stack.push(k + 1);
          }
        }
      }
    };
    if (gen0 > 1e9) {
      mark.fill(0);
      gen0 = 0;
    }
    gen0++;
    add(cur, 0, 0);
    for (let at = 0; at < len; at++) {
      if (hit && !whole) return true;
      if (whole && !cur.length) return false;
      hit = false;
      gen0++;
      const c = cs[at];
      spend(1 + cur.length);
      for (let k = 0; k < cur.length; k++) {
        const pc = cur[k];
        if (tests[pc]!(c)) add(next, pc + 1, at + 1);
      }
      if (!whole) add(next, 0, at + 1);
      const t = cur;
      cur = next;
      next = t;
      next.length = 0;
    }
    return hit;
  };
}
