import { refuse } from 'formulast';

export const MAX_ALTS = 64;

interface Brackets {
  neg: boolean;
  ranges: number[];
  /** Ranges whose ends are compared with either case when folding. */
  either: number[];
}
/** A token: a code point, STAR, ANY, or a bracket set. */
const STAR = -1;
const ANY = -2;
type Tok = number | Brackets;
/** One path segment of a pattern, or null for **. */
type Seg = {
  toks: Tok[];
  lit: string | null;
  dot: boolean;
  /** Literal runs between stars, when the segment has nothing but literals and stars. */
  parts: string[] | null;
  /** Fewest characters that can match. */
  min: number;
  /** Longest literal run. */
  need: string;
  /** Bits for the literal characters that must appear. */
  mask: number;
} | null;

export interface Compiled {
  /** 1 absolute only, 0 relative only, -1 either. */
  abs: number;
  segs: Seg[];
  /** Segments before the first ** and after the last. */
  head: number;
  tail: number;
  /** Fewest path segments that can match. */
  min: number;
}
export interface Path {
  abs: boolean;
  segs: string[];
  codes: (number[] | undefined)[];
  masks: number[];
  /** First and last segments that start with a dot, or -1. */
  dot: number;
  lastDot: number;
}
export interface Budget {
  left: number;
}

const lower = (c: number) => (c >= 65 && c <= 90 ? c + 32 : c);

const CLASSES = new Map<string, number[]>([
  ['alnum', [48, 57, 65, 90, 97, 122]],
  ['alpha', [65, 90, 97, 122]],
  ['blank', [9, 9, 32, 32]],
  ['cntrl', [0, 31, 127, 127]],
  ['digit', [48, 57]],
  ['graph', [33, 126]],
  ['lower', [97, 122]],
  ['print', [32, 126]],
  ['punct', [33, 47, 58, 64, 91, 96, 123, 126]],
  ['space', [9, 13, 32, 32]],
  ['upper', [65, 90]],
  ['xdigit', [48, 57, 65, 70, 97, 102]],
]);

const bit = (c: number) => 1 << ((c * 7) % 31);
const codes = (s: string) => Array.from(s, (c) => c.codePointAt(0)!);
const ch = (c: number) => String.fromCharCode(c);
const C = (s: string) => s.charCodeAt(0);

type Fail = (m: string) => never;

/** Reads a bracket expression starting after "[". Returns the set and the index after "]". */
function bracket(
  p: number[],
  i: number,
  git: boolean,
  fold: boolean,
  fail: Fail,
): [Brackets, number] {
  const s: Brackets = { neg: false, ranges: [], either: [] };
  if (p[i] === C('!') || p[i] === C('^')) {
    s.neg = true;
    i++;
  }
  const one = (): number => {
    if (i >= p.length) fail('has a [ without a closing ]. Write a literal [ as \\[.');
    let c = p[i++];
    if (c === C('\\')) {
      if (i >= p.length) fail('ends with a lone backslash.');
      c = p[i++];
    } else if (c === C('/')) fail('has a / inside brackets.');
    return c;
  };
  let first = true;
  while (first || p[i] !== C(']')) {
    if (i >= p.length) fail('has a [ without a closing ]. Write a literal [ as \\[.');
    if (p[i] === C('[')) {
      if (p[i + 1] === C(':')) {
        let e = i + 2;
        while (e < p.length && p[e] !== C(']')) e++;
        const name = String.fromCodePoint(...p.slice(i + 2, e - 1));
        const r = p[e - 1] === C(':') && e < p.length ? CLASSES.get(name) : undefined;
        if (!r) fail(`has an unsupported character class [:${name.slice(0, 20)}:].`);
        (fold ? s.either : s.ranges).push(...r!);
        i = e + 1;
        if (p[i] === C('-') && p[i + 1] !== C(']'))
          fail('uses a character class as the end of a range.');
        first = false;
        continue;
      }
      if (!git || p[i + 1] === C('.') || p[i + 1] === C('='))
        fail('has an unsupported [ inside brackets. Escape it as \\[.');
    }
    if (first && p[i] === C(']') && !git) fail('starts a bracket set with ]. Escape it as \\].');
    first = false;
    const a = one();
    if (p[i] === C('-') && i + 1 < p.length && p[i + 1] !== C(']')) {
      i++;
      if (p[i] === C('[')) fail('uses [ as the end of a range.');
      const b = one();
      if (b < a) fail(`has a reversed range ${ch(a)}-${ch(b)}.`);
      (fold ? s.either : s.ranges).push(a, b);
    } else {
      // Git folds only the path's letter here, so a lone capital in brackets never matches.
      const c = fold && !git ? lower(a) : a;
      s.ranges.push(c, c);
    }
  }
  return [s, i + 1];
}

/** Expands {a,b} groups, keeping escapes and brackets intact. */
export function expand(src: string, fail: Fail): string[] {
  const p = Array.from(src);
  const all = codes(src);
  let budget = 0;
  // Parses until "," or "}" at this depth (when nested) and returns alternatives.
  let i = 0;
  const seq = (depth: number): string[] => {
    let acc = [''];
    const join = (alts: string[]) => {
      budget += acc.length * alts.length;
      if (acc.length * alts.length > MAX_ALTS || budget > 2000)
        fail(`expands to more than ${MAX_ALTS} alternatives.`);
      const next: string[] = [];
      for (const a of acc) for (const b of alts) next.push(a + b);
      acc = next;
    };
    let lit = '';
    const flush = () => {
      if (lit) acc = acc.map((a) => a + lit);
      lit = '';
    };
    while (i < p.length) {
      const c = p[i];
      if (c === '\\') {
        lit += c + (p[i + 1] ?? '');
        i += 2;
      } else if (c === '[') {
        const [, e] = bracket(all, i + 1, false, false, fail);
        lit += p.slice(i, e).join('');
        i = e;
      } else if (c === '{') {
        if (depth > 8) fail('nests braces too deeply.');
        i++;
        const start = i;
        const alts: string[] = [];
        let commas = 0;
        for (;;) {
          for (const a of seq(depth + 1)) alts.push(a);
          if (alts.length > MAX_ALTS) fail(`expands to more than ${MAX_ALTS} alternatives.`);
          if (i >= p.length) fail('has a { without a closing }. Write a literal { as \\{.');
          if (p[i++] === '}') break;
          commas++;
        }
        if (!commas) {
          const body = p.slice(start, i - 1).join('');
          fail(
            body.includes('..')
              ? 'uses a brace range such as {1..9}, which is not supported. List the choices as {1,2,3}.'
              : 'has braces without a comma. Write literal braces as \\{ and \\}.',
          );
        }
        flush();
        join(alts);
      } else if (c === '}') {
        if (!depth) fail('has a } without an opening {. Write a literal } as \\}.');
        break;
      } else if (c === ',' && depth) break;
      else {
        lit += c;
        i++;
      }
    }
    flush();
    return acc;
  };
  return seq(0);
}

export function compile(src: string, git: boolean, fold: boolean, fail: Fail): Compiled {
  let p = codes(src);
  let abs = false;
  if (!git && p[0] === C('/')) {
    abs = true;
    p = p.slice(1);
  }
  const segs: Seg[] = [];
  let toks: Tok[] = [];
  let raw = '';
  const end = () => {
    if (!raw) fail('has an empty path segment (a doubled or trailing /).');
    if (raw === '.' || raw === '..') fail(`has a “${raw}” segment, which is not supported.`);
    if (raw === '**' || (git && /^\*\*+$/.test(raw))) {
      if (segs[segs.length - 1] !== null) segs.push(null);
    } else {
      if (!git && raw.includes('**'))
        fail(
          'uses ** inside a longer segment. Put ** between slashes, as in a/**/b, or use a single *.',
        );
      const str = (x: Tok[]) => String.fromCodePoint(...(x as number[]));
      const plain = toks.every((t) => typeof t === 'number' && t !== ANY);
      let parts: string[] | null = null;
      let lit: string | null = null;
      let min = 0;
      let need = '';
      let mask = 0;
      const runs: string[] = [];
      let cur: Tok[] = [];
      const close = () => {
        const r = str(cur);
        runs.push(r);
        if (r.length > need.length) need = r;
        cur = [];
      };
      for (const t of toks) {
        if (t !== STAR) min++;
        if (typeof t === 'number' && t >= 0) {
          cur.push(t);
          mask |= bit(t);
        } else close();
      }
      close();
      if (plain) {
        if (runs.length === 1) lit = runs[0];
        else parts = runs;
      }
      segs.push({ toks, lit, dot: toks[0] === 46, parts, min, need, mask });
    }
    toks = [];
    raw = '';
  };
  for (let i = 0; i < p.length; ) {
    const c = p[i];
    const at = i;
    if (c === C('/')) {
      end();
      i++;
      continue;
    }
    if (c === C('*')) {
      if (toks[toks.length - 1] !== STAR) toks.push(STAR);
      i++;
    } else if (c === C('?')) {
      toks.push(ANY);
      i++;
    } else if (c === C('[')) {
      const [s, e] = bracket(p, i + 1, git, fold, fail);
      toks.push(s);
      i = e;
    } else if (c === C('\\')) {
      if (i + 1 >= p.length) fail('ends with a lone backslash.');
      if (p[i + 1] === C('/')) fail('escapes a /, which is not supported.');
      toks.push(fold ? lower(p[i + 1]) : p[i + 1]);
      i += 2;
    } else {
      if (!git && p[i + 1] === C('(') && '?*+@!'.includes(ch(c)))
        fail('uses an extended glob such as @(a|b), which is not supported. Try {a,b}.');
      toks.push(fold ? lower(c) : c);
      i++;
    }
    raw += String.fromCodePoint(...p.slice(at, i));
  }
  end();
  const m = segs.length;
  let head = segs.indexOf(null);
  if (head < 0) head = m;
  const tail = head === m ? 0 : m - 1 - segs.lastIndexOf(null);
  let min = 0;
  for (const s of segs) if (s) min++;
  if (m > 1 && segs[m - 1] === null) min++;
  // A leading ** also reaches absolute paths, as in minimatch.
  return { abs: abs ? 1 : head === 0 ? -1 : 0, segs, head, tail, min };
}

export function makePath(segs: string[], abs: boolean, fold: boolean): Path {
  let dot = -1;
  let lastDot = -1;
  for (let i = 0; i < segs.length; i++)
    if (segs[i].charCodeAt(0) === 46) {
      if (dot < 0) dot = i;
      lastDot = i;
    }
  return {
    abs,
    dot,
    lastDot,
    segs: fold ? segs.map((s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase())) : segs,
    codes: [],
    masks: [],
  };
}

function inSet(s: Brackets, c: number, fold: boolean): boolean {
  const r = s.ranges;
  for (let i = 0; i < r.length; i += 2) if (c >= r[i] && c <= r[i + 1]) return !s.neg;
  if (fold) {
    const e = s.either;
    const u = c >= 97 && c <= 122 ? c - 32 : c;
    for (let i = 0; i < e.length; i += 2)
      if ((c >= e[i] && c <= e[i + 1]) || (u >= e[i] && u <= e[i + 1])) return !s.neg;
  }
  return s.neg;
}

function spend(b: Budget, n: number) {
  b.left -= n;
  if (b.left < 0)
    refuse(
      'These patterns and paths take too much work to match. Use fewer or simpler ones.',
      'patterns',
    );
}

/** Matches one segment, remembering only the latest * so the work stays bounded. */
function segMatch(
  s: NonNullable<Seg>,
  path: Path,
  i: number,
  fold: boolean,
  dots: boolean,
  b: Budget,
): boolean {
  const str = path.segs[i];
  if (s.lit !== null) return s.lit === str;
  if (str.length < s.min) return false;
  if (!dots && !s.dot && str.charCodeAt(0) === 46) return false;
  const parts = s.parts;
  if (parts !== null) {
    const last = parts.length - 1;
    const pre = parts[0];
    const post = parts[last];
    if (post !== '' && !str.endsWith(post)) return false;
    if (pre !== '' && !str.startsWith(pre)) return false;
    if (last === 1) return true;
    b.left -= 4 * last;
    let at = pre.length;
    const stop = str.length - post.length;
    for (let k = 1; k < last; k++) {
      at = str.indexOf(parts[k], at);
      if (at < 0) return false;
      at += parts[k].length;
      if (at > stop) return false;
    }
    return true;
  }
  let cs = path.codes[i];
  if (cs === undefined) {
    cs = path.codes[i] = codes(str);
    let mask = 0;
    for (let j = 0; j < cs.length; j++) mask |= bit(cs[j]);
    path.masks[i] = mask;
    b.left -= 2 * cs.length;
  }
  if ((path.masks[i] & s.mask) !== s.mask) return false;
  if (s.need.length > 1 && str.indexOf(s.need) < 0) return false;
  const n = cs.length;
  if (n < s.min) return false;
  const t = s.toks;
  const m = t.length;
  const end = t[m - 1];
  if (typeof end === 'number' && end >= 0 && cs[n - 1] !== end) return false;
  let k = 0;
  let j = 0;
  let star = -1;
  let mark = 0;
  let work = 16;
  while (j < n) {
    const tok = t[k];
    if (tok === STAR) {
      star = k++;
      mark = j;
      continue;
    }
    work += 3;
    if (k < m) {
      const c = cs[j];
      let hit = tok === c || tok === ANY;
      if (!hit && typeof tok !== 'number') {
        work += 2 + ((tok.ranges.length + tok.either.length) >> 1);
        hit = inSet(tok, c, fold);
      }
      if (hit) {
        k++;
        j++;
        continue;
      }
    }
    if (star < 0) break;
    k = star + 1;
    j = ++mark;
    if (work > 2000) {
      spend(b, work);
      work = 0;
    }
  }
  b.left -= work;
  if (b.left < 0) spend(b, 0);
  return j === n && (k === m || (k === m - 1 && t[k] === STAR));
}

function noneHidden(path: Path, lo: number, hi: number, b: Budget): boolean {
  if (path.lastDot < lo || path.dot >= hi) return true;
  if (path.dot >= lo || path.lastDot < hi) return false;
  spend(b, hi - lo);
  for (let i = lo; i < hi; i++) if (path.segs[i].charCodeAt(0) === 46) return false;
  return true;
}

/** Matches the first `len` segments of a path. */
export function matches(
  g: Compiled,
  path: Path,
  len: number,
  fold: boolean,
  dots: boolean,
  b: Budget,
): boolean {
  if (g.abs >= 0 && (g.abs === 1) !== path.abs) return false;
  if (len < g.min) return false;
  const segs = g.segs;
  const m = segs.length;
  const head = g.head;
  if (head === m) {
    if (m !== len) return false;
    if (m > 1) {
      spend(b, 3 * m);
      if (!segMatch(segs[0]!, path, 0, fold, dots, b)) return false;
    }
    for (let i = m - 1; i >= (m > 1 ? 1 : 0); i--)
      if (!segMatch(segs[i]!, path, i, fold, dots, b)) return false;
    return true;
  }
  const tail = g.tail;
  const hi = len - tail;
  if (head + tail > 1) {
    spend(b, 2 * (head + tail));
    if (head > 0 && !segMatch(segs[0]!, path, 0, fold, dots, b)) return false;
  }
  for (let i = 0; i < tail; i++)
    if (!segMatch(segs[m - tail + i]!, path, hi + i, fold, dots, b)) return false;
  for (let i = head + tail > 1 ? 1 : 0; i < head; i++)
    if (!segMatch(segs[i]!, path, i, fold, dots, b)) return false;
  const last = m - 1 - tail;
  if (head === last) {
    // One ** spans everything between the fixed ends.
    if (!dots && path.dot >= 0) return noneHidden(path, head, hi, b);
    return true;
  }
  // Several **: place each fixed run at its earliest fit.
  let at = head;
  let k = head + 1;
  const stop = tail === 0 ? hi - 1 : hi;
  while (k < last) {
    let e = k;
    while (segs[e] !== null) e++;
    const w = e - k;
    spend(b, 8 + (6 + 4 * w) * (hi - at));
    for (;;) {
      if (at + w > stop) return false;
      let i = 0;
      while (i < w && segMatch(segs[k + i]!, path, at + i, fold, dots, b)) i++;
      if (i === w) break;
      if (!dots && path.segs[at].charCodeAt(0) === 46) return false;
      at++;
    }
    at += w;
    k = e + 1;
  }
  return dots || path.dot < 0 || noneHidden(path, at, hi, b);
}

export interface Entry<T> {
  g: Compiled;
  rule: T;
  dirOnly: boolean;
  /** Matches the last segment alone. */
  base: boolean;
}

type Buckets<T> = Map<string, { stamp: number; items: Entry<T>[] }>;

/**
 * Rules grouped by two characters that the last path segment must contain,
 * so most rules are never tried on a path.
 */
export class Index<T> {
  private exact: Buckets<T> = new Map();
  private pairs: Buckets<T> = new Map();
  private rest: Entry<T>[] = [];
  private rank = new Map<Entry<T>, number>();
  private cache = new Map<string, Entry<T>[]>();
  private all: Entry<T>[];
  private stamp = 0;
  constructor(entries: Entry<T>[]) {
    this.all = entries;
    if (entries.length <= 6) return;
    entries.forEach((e, i) => {
      this.rank.set(e, i);
      const s = e.g.segs[e.g.segs.length - 1];
      if (s !== null && s.lit !== null) this.add(this.exact, s.lit, e);
      else if (s !== null && s.need.length >= 2) this.add(this.pairs, s.need.slice(-2), e);
      else this.rest.push(e);
    });
  }
  private add(map: Buckets<T>, key: string, e: Entry<T>) {
    const l = map.get(key);
    if (l) l.items.push(e);
    else map.set(key, { stamp: 0, items: [e] });
  }
  private candidates(name: string): Entry<T>[] {
    if (this.all.length <= 6) return this.all;
    let c = this.cache.get(name);
    if (c) return c;
    c = this.rest.slice();
    let more = false;
    const x = this.exact.get(name);
    if (x) {
      for (const e of x.items) c.push(e);
      more = true;
    }
    if (this.pairs.size) {
      const stamp = ++this.stamp;
      for (let i = 0; i + 2 <= name.length; i++) {
        const l = this.pairs.get(name.slice(i, i + 2));
        if (l && l.stamp !== stamp) {
          l.stamp = stamp;
          for (const e of l.items) c.push(e);
          more = true;
        }
      }
    }
    if (more) c.sort((p, q) => this.rank.get(p)! - this.rank.get(q)!);
    else c = this.rest;
    this.cache.set(name, c);
    return c;
  }
  /** First entry, in the given order, that matches. */
  find(path: Path, len: number, dir: boolean, fold: boolean, dots: boolean, b: Budget): T | null {
    const c = this.candidates(path.segs[len - 1]);
    spend(b, 4 + 2 * c.length);
    for (let i = 0; i < c.length; i++) {
      const e = c[i];
      if (e.dirOnly && !dir) continue;
      if (e.base) {
        const s = e.g.segs[0];
        if (s === null || segMatch(s, path, len - 1, fold, dots, b)) return e.rule;
      } else if (matches(e.g, path, len, fold, dots, b)) return e.rule;
    }
    return null;
  }
}
