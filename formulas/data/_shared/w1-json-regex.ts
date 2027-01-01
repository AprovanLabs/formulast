// A backtracking-free regular expression matcher with a work meter. Results are cached,
// required literals are checked first, and the automaton runs as a lazily built DFA.
// 'iregexp' follows RFC 9485; 'ecma' is a subset of ECMAScript patterns with the u flag.
import { refuse } from 'formulast';
import type { Spend } from './w1-json-core';

export type Dialect = 'iregexp' | 'ecma';
type Test = (c: number) => boolean;
type Ast =
  | { k: 'c'; t: Test; c?: number }
  | { k: 'a'; op: number }
  | { k: 'cat' | 'alt'; xs: Ast[] }
  | { k: 'rep'; x: Ast; lo: number; hi: number };

/** The pattern is outside the dialect. */
export class BadPattern {
  constructor(public message: string) {}
}

const MAX_LEN = 2000;
const MAX_PROG = 1200;
const INF = Number.POSITIVE_INFINITY;
const CHAR = 0;
const SPLIT = 1;
const JMP = 2;
const DONE = 3;
const BOL = 4;
const EOL = 5;
const WB = 6;
const NWB = 7;

const CATS = /^(L[lmotu]?|M[cen]?|N[dlo]?|P[cdefios]?|Z[lps]?|S[ckmo]?|C[cfno]?)$/;
/** Remembers recent answers; sparse object keys get slow in the sandbox. */
function remember(t: Test, size = 256): Test {
  const keys = new Int32Array(size).fill(-1);
  const vals = new Uint8Array(size);
  return (c) => {
    const k = c & (size - 1);
    if (keys[k] === c) return vals[k] === 1;
    const r = t(c);
    keys[k] = c;
    vals[k] = r ? 1 : 0;
    return r;
  };
}

const catCache: Record<string, Test> = Object.create(null);
const negated: Record<string, Test> = Object.create(null);
function category(name: string): Test | null {
  let t = catCache[name];
  if (!t) {
    let re: RegExp;
    try {
      re = new RegExp(`\\p{${name}}`, 'u');
    } catch {
      return null;
    }
    t = remember((c) => re.test(String.fromCodePoint(c)), 1024);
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

const lit = (c: number): Ast => ({ k: 'c', t: (d) => d === c, c });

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
      while (i < p.length && ch() !== '}' && name.length < 60) name += ch(i++);
      if (ch() !== '}') bad('Unclosed \\p{…}.');
      i++;
      const known = ecma ? /^[A-Za-z_]+(=[A-Za-z_]+)?$/.test(name) : CATS.test(name);
      const t = known ? category(name) : null;
      if (!t)
        return bad(
          ecma
            ? `Unknown Unicode property "${name}".`
            : `Unsupported Unicode property "${name}". Use a general category such as L or Nd.`,
        );
      if (e === 'p') return t;
      negated[name] ??= not(t);
      return negated[name];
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
    if (e === 'c') {
      if (!/^[A-Za-z]$/.test(ch())) bad('\\c needs a letter.');
      return p[i++] % 32;
    }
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
    let merged = '';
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
      const from = i;
      const a = one();
      if (ch() === '-' && i + 1 < p.length && ch(i + 1) !== ']') {
        i++;
        const b = one();
        if (typeof a !== 'number' || typeof b !== 'number')
          return bad('A range needs single characters.');
        if (b < a) bad('A character range is reversed.');
        ranges.push(a, b);
      } else if (typeof a === 'number') ranges.push(a, a);
      else if (!tests.includes(a)) {
        tests.push(a);
        merged += String.fromCodePoint(...p.slice(from, i));
      }
    }
    let inRange: Test = (c) => {
      for (let k = 0; k < ranges.length; k += 2)
        if (c >= ranges[k] && c <= ranges[k + 1]) return true;
      return false;
    };
    if (ranges.length > 16) {
      const order: number[] = [];
      for (let k = 0; k < ranges.length; k += 2) order.push(k);
      order.sort((u, v) => ranges[u] - ranges[v]);
      const lo: number[] = [];
      const hi: number[] = [];
      for (const k of order) {
        const z = lo.length - 1;
        if (z >= 0 && ranges[k] <= hi[z] + 1) hi[z] = Math.max(hi[z], ranges[k + 1]);
        else {
          lo.push(ranges[k]);
          hi.push(ranges[k + 1]);
        }
      }
      inRange = (c) => {
        let u = 0;
        let v = lo.length - 1;
        while (u <= v) {
          const m = (u + v) >> 1;
          if (c < lo[m]) v = m - 1;
          else if (c > hi[m]) u = m + 1;
          else return true;
        }
        return false;
      };
    }
    if (tests.length > 4) {
      // One native class is cheaper than testing each escape in turn.
      const re = new RegExp(`[${merged}]`, 'u');
      tests.length = 0;
      tests.push((c) => re.test(String.fromCodePoint(c)));
    }
    const raw: Test = (c) => {
      if (inRange(c)) return true;
      for (const f of tests) if (f(c)) return true;
      return false;
    };
    const t = neg ? not(raw) : raw;
    if (ranges.length <= 6 && !tests.length) return t;
    return remember(t);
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
      if (++depth > 50) refuse('A regular expression nests groups too deeply.');
      if (ecma && ch() === '?') {
        i++;
        if (ch() === ':') i++;
        else if (ch() === '<' && ch(i + 1) !== '=' && ch(i + 1) !== '!') {
          i++;
          let name = '';
          while (i < p.length && ch() !== '>') name += ch(i++);
          if (ch() !== '>' || !/^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u.test(name))
            bad('Unsupported group name.');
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
      return typeof x === 'number' ? lit(x) : { k: 'c', t: x };
    }
    if (ecma && e === '^') return { k: 'a', op: BOL };
    if (ecma && e === '$') return { k: 'a', op: EOL };
    if (!ecma && c >= 0xd800 && c <= 0xdfff) bad('Lone surrogate in the pattern.');
    return lit(c);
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
      if (x.k === 'cat') for (const m of x.xs) xs.push(m);
      else xs.push(x);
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
type Engine = (s: string, whole: boolean, spend: Spend) => boolean;

/** Memory shared by every matcher of one run, which is known by its meter. */
type Pool = { states: number; cached: number; chars: number };
const pools = new WeakMap<Spend, Pool>();
function poolOf(spend: Spend): Pool {
  let p = pools.get(spend);
  if (!p) {
    p = { states: 0, cached: 0, chars: 0 };
    pools.set(spend, p);
  }
  return p;
}

const isSurr = (c: number) => c >= 0xd800 && c <= 0xdfff;
const litOf = (n: Ast): string =>
  n.k === 'c' && n.c !== undefined && !isSurr(n.c) ? String.fromCodePoint(n.c) : '';

/** Folds alternatives of single characters, such as (?:a|b), into one test. */
function fold(n: Ast): Ast {
  if (n.k === 'cat') return { k: 'cat', xs: n.xs.map(fold) };
  if (n.k === 'rep') {
    if (n.hi === 0) return { k: 'cat', xs: [] };
    const x = fold(n.x);
    return n.lo === 1 && n.hi === 1 ? x : { k: 'rep', x, lo: n.lo, hi: n.hi };
  }
  if (n.k === 'alt') {
    const xs = n.xs.map(fold);
    if (xs.length <= 16 && xs.every((x) => x.k === 'c')) {
      const ts = xs.map((x) => (x as { t: Test }).t);
      return {
        k: 'c',
        t: (c) => {
          for (let i = 0; i < ts.length; i++) if (ts[i](c)) return true;
          return false;
        },
      };
    }
    return { k: 'alt', xs };
  }
  return n;
}

function minLen(n: Ast): number {
  if (n.k === 'c') return 1;
  if (n.k === 'a') return 0;
  if (n.k === 'rep') return n.lo ? n.lo * minLen(n.x) : 0;
  let m = n.k === 'cat' ? 0 : INF;
  for (const x of n.xs) m = n.k === 'cat' ? m + minLen(x) : Math.min(m, minLen(x));
  return m;
}

/** Roughly how many instructions the expanded automaton needs. */
function sizeOf(n: Ast): number {
  if (n.k === 'c' || n.k === 'a') return 1;
  if (n.k === 'rep') {
    const b = sizeOf(n.x) + 1;
    return n.hi === INF ? (n.lo + 1) * b + 1 : n.hi * b;
  }
  let m = 1;
  for (const x of n.xs) m += sizeOf(x) + (n.k === 'alt' ? 2 : 0);
  return m;
}

const hasAnchor = (n: Ast): boolean =>
  n.k === 'a' || (n.k === 'rep' ? hasAnchor(n.x) : n.k !== 'c' && n.xs.some(hasAnchor));

const NEVER: Ast = { k: 'c', t: () => false };

/** The same pattern for texts of at most `most` characters, with unreachable counts cut. */
function clamp(n: Ast, most: number): Ast {
  if (n.k === 'cat' || n.k === 'alt') return { k: n.k, xs: n.xs.map((x) => clamp(x, most)) };
  if (n.k !== 'rep') return n;
  const x = clamp(n.x, most);
  const w = minLen(x);
  if (w > 0) {
    const fit = Math.floor(most / w);
    if (n.lo > fit) return NEVER;
    return { k: 'rep', x, lo: n.lo, hi: n.hi >= fit ? INF : n.hi };
  }
  // Past `most` rounds, further rounds of a body that may match nothing add nothing new.
  const cap = most + 1;
  return { k: 'rep', x, lo: Math.min(n.lo, cap), hi: n.hi > cap ? INF : n.hi };
}

/** The longest literal text that every match contains. */
function required(n: Ast): string {
  if (n.k === 'c') return litOf(n);
  if (n.k === 'rep') return n.lo > 0 ? required(n.x) : '';
  if (n.k !== 'cat') return '';
  let best = '';
  let run = '';
  for (const x of n.xs) {
    const l = litOf(x);
    if (l) {
      run += l;
      continue;
    }
    if (run.length > best.length) best = run;
    run = '';
    const inner = required(x);
    if (inner.length > best.length) best = inner;
  }
  return run.length > best.length ? run : best;
}

// ---------- DFA over a Thompson automaton ----------

type State = {
  set: number[];
  bol: boolean;
  word: boolean;
  hit: boolean;
  end: boolean;
  dead: boolean;
  next: (State | undefined)[];
  far: (State | undefined)[] | null;
};

const MAX_STATES = 400;
const MAX_POOL = 3000;

function automaton(ast: Ast, cost?: Spend): Engine {
  const op: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  const tests: (Test | null)[] = [];
  let edges = false;
  let anchors = false;
  const emit = (o: number, a = 0, t: Test | null = null) => {
    op.push(o);
    x.push(a);
    y.push(0);
    tests.push(t);
    return op.length - 1;
  };
  const gen = (n: Ast): void => {
    if (n.k === 'c') emit(CHAR, 0, n.t);
    else if (n.k === 'a') {
      if (n.op >= WB) edges = true;
      else anchors = true;
      emit(n.op);
    } else if (n.k === 'cat') for (const m of n.xs) gen(m);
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
      for (let k = 0; k < n.lo; k++) gen(n.x);
      if (n.hi === INF) {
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
  if (cost) cost(op.length * 2);
  const mark = new Int32Array(op.length);
  let stamp = 0;
  const stack: number[] = [];
  let hit = false;
  let work = 0;

  /** The character instructions reachable from `from`; sets `hit`. */
  const close = (from: number[], bol: boolean, eol: boolean, edge: boolean): number[] => {
    if (++stamp > 2e9) {
      mark.fill(0);
      stamp = 1;
    }
    hit = false;
    const out: number[] = [];
    for (let i = 0; i < from.length; i++) stack.push(from[i]);
    while (stack.length) {
      const k = stack.pop()!;
      if (mark[k] === stamp) continue;
      mark[k] = stamp;
      work++;
      const o = op[k];
      if (o === CHAR) out.push(k);
      else if (o === SPLIT) stack.push(y[k], x[k]);
      else if (o === JMP) stack.push(x[k]);
      else if (o === DONE) hit = true;
      else if (o === BOL ? bol : o === EOL ? eol : edge === (o === WB)) stack.push(k + 1);
    }
    return out;
  };

  const asc = (a: number, b: number) => a - b;
  const WIN: State = {
    set: [],
    bol: false,
    word: false,
    hit: true,
    end: true,
    dead: false,
    next: [],
    far: null,
  };

  // Characters beyond ASCII that the same tests accept share their transitions.
  const kinds: Test[] = [];
  for (const f of tests) if (f && !kinds.includes(f) && kinds.length <= 48) kinds.push(f);
  const grouped = kinds.length <= 48;
  const kindIds: Record<string, number> = {};
  const fewIds: number[] = [];
  let kindCount = 0;
  let seenC: Int32Array | null = null;
  let seenK: Int32Array | null = null;
  const kindOf = (c: number): number => {
    if (!seenC || !seenK) {
      seenC = new Int32Array(256).fill(-1);
      seenK = new Int32Array(256);
    }
    const slot = c & 255;
    if (seenC[slot] === c) return seenK[slot];
    let sig = '';
    let bits = 0;
    for (let i = 0; i < kinds.length; i++) {
      if (kinds[i](c)) bits |= 1 << (i & 15);
      if ((i & 15) === 15) {
        sig += `${bits},`;
        bits = 0;
      }
    }
    work += 3 + kinds.length;
    let id: number | undefined;
    if (kinds.length <= 10) {
      id = fewIds[bits];
      if (id === undefined) id = fewIds[bits] = kindCount++;
    } else {
      sig += bits;
      id = kindIds[sig];
      if (id === undefined) id = kindIds[sig] = kindCount++;
    }
    seenC[slot] = c;
    seenK[slot] = id;
    return id;
  };

  const machine = (whole: boolean) => {
    let start: State | null = null;
    let table: Record<string, State> = {};
    let count = 0;
    let pool: Pool | null = null;
    const make = (from: number[], bol: boolean, word: boolean): State => {
      let set = from;
      let now = false;
      let end: boolean;
      if (edges) {
        close(from, bol, true, word);
        end = hit;
      } else {
        set = close(from, bol, false, false);
        now = end = hit;
        if (anchors && !now) {
          close(from, bol, true, false);
          end = hit;
        }
        if (now && !whole) return WIN;
      }
      if (set.length > 1) set.sort(asc);
      const b = edges && bol;
      const w = edges && word;
      const key = `${b ? 'b' : ''}${w ? 'w' : ''}${end ? 'e' : 'n'}${set.join(',')}`;
      let st = table[key];
      if (st) return st;
      work += 8 + set.length;
      if (count >= MAX_STATES || (pool && pool.states >= MAX_POOL && count > 8)) {
        if (pool) pool.states -= count;
        table = {};
        count = 0;
        start = null;
      }
      count++;
      if (pool) pool.states++;
      st = {
        set,
        bol: b,
        word: w,
        hit: now,
        end,
        dead: !set.length && (whole || !end),
        next: [],
        far: null,
      };
      table[key] = st;
      return st;
    };
    const step = (st: State, c: number): State => {
      let set = st.set;
      const w = edges && isWord(c);
      if (edges) {
        set = close(st.set, st.bol, false, st.word !== w);
        if (hit && !whole) return WIN;
      }
      const to: number[] = [];
      work += set.length;
      for (let i = 0; i < set.length; i++) {
        const k = set[i];
        if (tests[k]!(c)) to.push(k + 1);
      }
      if (!whole) to.push(0);
      return make(to, false, w);
    };
    return (s: string, spend: Spend): boolean => {
      pool ??= poolOf(spend);
      work = 0;
      start ??= make([0], true, false);
      let st = start;
      const len = s.length;
      let i = 0;
      let res = false;
      if (st.hit && !whole) res = true;
      else {
        for (; i < len; i++) {
          if (st.dead) break;
          let c = s.charCodeAt(i);
          let nx: State | undefined;
          if (c < 128) {
            nx = st.next[c];
            if (nx === undefined) {
              nx = st.next[c] = step(st, c);
              if (work > 2000) {
                spend(work >> 1);
                work = 0;
              }
            }
          } else {
            if (c >= 0xd800 && c <= 0xdbff && i + 1 < len) {
              const d = s.charCodeAt(i + 1);
              if (d >= 0xdc00 && d <= 0xdfff) {
                c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
                i++;
              }
            }
            st.far ??= [];
            const far = st.far;
            const id = grouped ? kindOf(c) : -1;
            nx = id < 0 ? undefined : far[id];
            if (nx === undefined) {
              nx = step(st, c);
              if (id >= 0) far[id] = nx;
            }
            if (work > 2000) {
              spend(work >> 1);
              work = 0;
            }
          }
          st = nx;
          if (st.hit && !whole) {
            res = true;
            break;
          }
        }
        if (!res && i >= len) res = st.end;
      }
      spend(work * 0.5 + i * 0.6);
      return res;
    };
  };
  let full: ((s: string, spend: Spend) => boolean) | null = null;
  let part: ((s: string, spend: Spend) => boolean) | null = null;
  return (s, whole, spend) => {
    if (whole) {
      full ??= machine(true);
      return full(s, spend);
    }
    part ??= machine(false);
    return part(s, spend);
  };
}

// ---------- Position sets, for repetitions too long to expand ----------

function union(a: number[], b: number[]): number[] {
  if (!a.length) return b;
  if (!b.length) return a;
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const u = a[i];
    const v = b[j];
    if (u <= v) i++;
    if (v <= u) j++;
    out.push(Math.min(u, v));
  }
  while (i < a.length) out.push(a[i++]);
  while (j < b.length) out.push(b[j++]);
  return out;
}

function minus(a: number[], b: number[]): number[] {
  const out: number[] = [];
  let j = 0;
  for (const u of a) {
    while (j < b.length && b[j] < u) j++;
    if (b[j] !== u) out.push(u);
  }
  return out;
}

function sets(ast: Ast): Engine {
  return (s, whole, spend) => {
    const cs = points(s);
    const n = cs.length;
    spend(n * 0.5);
    const holds = (o: number, at: number) => {
      if (o === BOL) return at === 0;
      if (o === EOL) return at === n;
      const edge = (at > 0 && isWord(cs[at - 1])) !== (at < n && isWord(cs[at]));
      return edge === (o === WB);
    };
    const run = (t: Test, lo: number, hi: number, from: number[]): number[] => {
      const out: number[] = [];
      let k = 0;
      let src = -1;
      let begin = from[0];
      let j = begin;
      for (; j <= n; j++) {
        if (j > begin && !t(cs[j - 1])) {
          begin = j;
          src = -1;
        }
        while (k < from.length && from[k] <= j - lo) src = from[k++];
        if (src >= begin && j - src <= hi) out.push(j);
        else if (k === from.length) break;
      }
      spend(2 + (j - from[0]) * 0.4);
      return out;
    };
    const walk = (a: Ast, from: number[]): number[] => {
      if (!from.length) return from;
      spend(1 + from.length * 0.4);
      if (a.k === 'c') {
        const out: number[] = [];
        for (const j of from) if (j < n && a.t(cs[j])) out.push(j + 1);
        return out;
      }
      if (a.k === 'a') return from.filter((j) => holds(a.op, j));
      if (a.k === 'cat') {
        let cur = from;
        for (const m of a.xs) cur = walk(m, cur);
        return cur;
      }
      if (a.k === 'alt') {
        let acc: number[] = [];
        for (const m of a.xs) {
          acc = union(acc, walk(m, from));
          spend(acc.length * 0.4);
        }
        return acc;
      }
      if (a.k !== 'rep') return from;
      if (a.x.k === 'c') return run(a.x.t, a.lo, a.hi, from);
      let cur = from;
      for (let k = 0; k < a.lo && cur.length; k++) {
        const nx = walk(a.x, cur);
        if (nx.length === cur.length && nx.every((v, i) => v === cur[i])) break;
        cur = nx;
      }
      let acc = cur;
      for (let k = a.lo; k < a.hi && cur.length; k++) {
        cur = minus(walk(a.x, cur), acc);
        acc = union(acc, cur);
        spend(acc.length * 0.4);
      }
      return acc;
    };
    let from = [0];
    if (!whole) {
      from = [];
      for (let j = 0; j <= n; j++) from.push(j);
    }
    const end = walk(ast, from);
    return whole ? end.length > 0 && end[end.length - 1] === n : end.length > 0;
  };
}

/** Expands only as far as each text needs, or walks position sets. */
function large(ast: Ast): Engine {
  const built: Engine[] = [];
  let slow: Engine | null = null;
  return (s, whole, spend) => {
    let b = 0;
    let most = 32;
    while (most < s.length) {
      most = most < 1024 ? most * 2 : most + (most >> 2);
      b++;
    }
    let e = built[b];
    if (!e) {
      spend(50);
      const cut = clamp(ast, most);
      if (sizeOf(cut) <= MAX_PROG) e = automaton(cut, spend);
      else {
        slow ??= sets(ast);
        e = slow;
      }
      built[b] = e;
    }
    return e(s, whole, spend);
  };
}

/** One repeated character test, such as ^.{0,1000}$. */
function single(t: Test, lo: number, hi: number, head: boolean, tail: boolean): Engine {
  const ascii = new Uint8Array(128);
  return (s, whole, spend) => {
    const a = head || whole;
    const z = tail || whole;
    if (lo === 0 && !(a && z)) return true;
    const len = s.length;
    if (a && z && (len < lo || len > hi * 2)) return false;
    let run = 0;
    let i = 0;
    let res = false;
    for (; i < len; i++) {
      let c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < len) {
        const d = s.charCodeAt(i + 1);
        if (d >= 0xdc00 && d <= 0xdfff) {
          c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
          i++;
        }
      }
      let v = c < 128 ? ascii[c] : 0;
      if (v === 0) {
        v = t(c) ? 1 : 2;
        if (c < 128) ascii[c] = v;
      }
      if (v === 1) {
        run++;
        if (!z && run >= lo) {
          res = true;
          break;
        }
      } else {
        if (a) {
          run = -1;
          break;
        }
        run = 0;
      }
    }
    spend(i * 0.6);
    return res || (run >= lo && (!(a && z) || run <= hi));
  };
}

/** Compiles a pattern. Throws BadPattern when it is outside the dialect. */
export function compileRegex(src: string, dialect: Dialect, cost?: Spend): Matcher {
  const ast = fold(parse(src, dialect));
  let xs = ast.k === 'cat' ? ast.xs.slice() : [ast];
  let head = false;
  let tail = false;
  while (xs.length && xs[0].k === 'a' && xs[0].op === BOL) {
    head = true;
    xs.shift();
  }
  for (;;) {
    const z = xs[xs.length - 1];
    if (z?.k !== 'a' || z.op !== EOL) break;
    tail = true;
    xs.pop();
  }
  if (xs.length === 1 && xs[0].k === 'cat') xs = xs[0].xs;
  const body: Ast = xs.length === 1 ? xs[0] : { k: 'cat', xs };

  let engine: Engine;
  const lits = xs.map(litOf);
  if (lits.every((l) => l !== '')) {
    const l = lits.join('');
    engine = (s, whole) => {
      if (whole || (head && tail)) return s === l;
      if (head) return s.startsWith(l);
      if (tail) return s.endsWith(l);
      return s.includes(l);
    };
  } else if (body.k === 'c') engine = single(body.t, 1, 1, head, tail);
  else if (body.k === 'rep' && body.x.k === 'c')
    engine = single(body.x.t, body.lo, body.hi, head, tail);
  else {
    const least = minLen(body);
    const need = required(body);
    let pre = '';
    let post = '';
    if (body.k === 'cat') {
      for (let i = 0; i < lits.length && lits[i]; i++) pre += lits[i];
      for (let i = lits.length - 1; i >= 0 && lits[i]; i--) post = lits[i] + post;
    }
    const core = sizeOf(ast) > MAX_PROG ? large(ast) : automaton(ast, cost);
    // Without assertions a search can begin at the first place its leading literal occurs.
    const skip = pre !== '' && !head && !hasAnchor(body);
    engine = (s, whole, spend) => {
      if (s.length < least) return false;
      const h = head || whole;
      const z = tail || whole;
      if (h && pre && !s.startsWith(pre)) return false;
      if (z && post && !s.endsWith(post)) return false;
      if (skip && !whole) {
        const at = s.indexOf(pre);
        if (at < 0 || (need !== pre && !s.includes(need, at))) return false;
        return core(at ? s.slice(at) : s, false, spend);
      }
      if (need && !(h && need === pre) && !(z && need === post) && !s.includes(need)) return false;
      return core(s, whole, spend);
    };
  }

  const seen: [Record<string, boolean>, Record<string, boolean>] = [{}, {}];
  return (s, whole, spend) => {
    const len = s.length;
    if (len > 2000) {
      spend(2 + (len >> 5));
      return engine(s, whole, spend);
    }
    const memo = seen[whole ? 1 : 0];
    const key = `_${s}`;
    let r = memo[key];
    if (r !== undefined) {
      spend(1);
      return r;
    }
    spend(3 + (len >> 5));
    r = engine(s, whole, spend);
    const pool = poolOf(spend);
    if (pool.cached < 4000 && pool.chars < 200000) {
      pool.cached++;
      pool.chars += len + 8;
      memo[key] = r;
    }
    return r;
  };
}
