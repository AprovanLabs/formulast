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
  pre: string | null;
  post: string;
} | null;

export interface Compiled {
  abs: boolean;
  segs: Seg[];
  deep: boolean;
}
export interface Path {
  abs: boolean;
  segs: string[];
  codes: number[][];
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
      const lit = toks.every((t) => typeof t === 'number' && t >= 0)
        ? String.fromCodePoint(...(toks as number[]))
        : null;
      // Fast path for patterns with a single * among literals.
      let pre: string | null = null;
      let post = '';
      const star = toks.indexOf(STAR);
      if (star >= 0 && toks.every((t, k) => k === star || (typeof t === 'number' && t >= 0))) {
        pre = String.fromCodePoint(...(toks.slice(0, star) as number[]));
        post = String.fromCodePoint(...(toks.slice(star + 1) as number[]));
      }
      segs.push({ toks, lit, dot: toks[0] === 46, pre, post });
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
  return { abs, segs, deep: segs.includes(null) };
}

export function makePath(segs: string[], abs: boolean, fold: boolean): Path {
  const cs = segs.map((s) => (fold ? codes(s).map(lower) : codes(s)));
  return { abs, segs: fold ? cs.map((c) => String.fromCodePoint(...c)) : segs, codes: cs };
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

/** Matches one segment by carrying the set of reachable positions forward, token by token. */
function segMatch(
  s: NonNullable<Seg>,
  str: string,
  cs: number[],
  fold: boolean,
  dots: boolean,
  b: Budget,
): boolean {
  spend(b, 3);
  if (s.lit !== null) return s.lit === str;
  if (!dots && cs[0] === 46 && !s.dot) return false;
  if (s.pre !== null)
    return (
      str.length >= s.pre.length + s.post.length && str.startsWith(s.pre) && str.endsWith(s.post)
    );
  const t = s.toks;
  const n = cs.length;
  // Quick reject on fixed ends.
  const last = t[t.length - 1];
  if (typeof last === 'number' && last >= 0 && cs[n - 1] !== last) return false;
  const head = t[0];
  if (typeof head === 'number' && head >= 0 && cs[0] !== head) return false;
  let cur = new Uint8Array(n + 1);
  let nxt = new Uint8Array(n + 1);
  cur[0] = 1;
  let lo = 0;
  for (let k = 0; k < t.length; k++) {
    const tok = t[k];
    spend(
      b,
      4 +
        2 * (n - lo) +
        (typeof tok === 'number' ? 0 : ((tok.ranges.length + tok.either.length) * (n - lo)) >> 2),
    );
    let nlo = -1;
    if (tok === STAR) {
      for (let j = lo; j <= n; j++) cur[j] = 1;
      continue;
    }
    nxt.fill(0, lo);
    for (let j = lo; j < n; j++) {
      if (!cur[j]) continue;
      const c = cs[j];
      if (tok === ANY || tok === c || (typeof tok !== 'number' && inSet(tok, c, fold))) {
        nxt[j + 1] = 1;
        if (nlo < 0) nlo = j + 1;
      }
    }
    if (nlo < 0) return false;
    const tmp = cur;
    cur = nxt;
    nxt = tmp;
    lo = nlo;
  }
  return cur[n] === 1;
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
  if (g.abs !== path.abs) return false;
  const segs = g.segs;
  const m = segs.length;
  spend(b, 4);
  if (!g.deep) {
    if (m !== len) {
      return false;
    }
    for (let i = 0; i < m; i++)
      if (!segMatch(segs[i]!, path.segs[i], path.codes[i], fold, dots, b)) return false;
    return true;
  }
  const tail = segs[m - 1];
  if (tail && !segMatch(tail, path.segs[len - 1], path.codes[len - 1], fold, dots, b)) return false;
  const top = segs[0];
  if (top && !segMatch(top, path.segs[0], path.codes[0], fold, dots, b)) return false;
  let cur = new Uint8Array(len + 1);
  cur[0] = 1;
  for (let k = 0; k < m; k++) {
    const s = segs[k];
    const nxt = new Uint8Array(len + 1);
    let any = false;
    spend(b, 6 + 2 * len);
    if (s === null) {
      // A trailing /** needs at least one segment.
      const least = k === m - 1 && k > 0 ? 1 : 0;
      let on = false;
      for (let j = 0; j <= len; j++) {
        if (on && j > 0 && !dots && path.codes[j - 1][0] === 46) on = false;
        if (least === 0 && cur[j]) on = true;
        if (least === 1 && j > 0 && cur[j - 1] && (dots || path.codes[j - 1][0] !== 46)) on = true;
        if (on) {
          nxt[j] = 1;
          any = true;
        }
      }
    } else
      for (let j = 0; j < len; j++)
        if (cur[j] && segMatch(s, path.segs[j], path.codes[j], fold, dots, b)) {
          nxt[j + 1] = 1;
          any = true;
        }
    if (!any) return false;
    cur = nxt;
  }
  return cur[len] === 1;
}
