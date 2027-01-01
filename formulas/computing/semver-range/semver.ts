import { refuse } from 'formulast';

export interface Ver {
  n: [number, number, number];
  pre: string[];
  build: string[];
}
interface Cmp {
  op: string;
  v: Ver;
}

const NUM = /^(0|[1-9]\d*)$/;
const ID = /^[0-9A-Za-z-]+$/;
const DIGITS = /^\d+$/;
const clip = (t: string) => (t.length > 40 ? `${t.slice(0, 39)}…` : t);

export function readIds(t: string, pre: boolean): string[] | null {
  const ids = t.split('.');
  for (const id of ids) {
    if (!ID.test(id)) return null;
    if (DIGITS.test(id) && (id.length > 15 || (pre && !NUM.test(id)))) return null;
  }
  return ids;
}

/** Splits off build and prerelease. */
function split(t: string): { core: string[]; pre: string[]; build: string[] } | null {
  let rest = t;
  let build: string[] = [];
  let pre: string[] = [];
  const plus = rest.indexOf('+');
  if (plus >= 0) {
    const b = readIds(rest.slice(plus + 1), false);
    if (!b) return null;
    build = b;
    rest = rest.slice(0, plus);
  }
  const dash = rest.indexOf('-');
  if (dash >= 0) {
    const p = readIds(rest.slice(dash + 1), true);
    if (!p) return null;
    pre = p;
    rest = rest.slice(0, dash);
  }
  return { core: rest.split('.'), pre, build };
}

const okNum = (t: string) => NUM.test(t) && t.length <= 15;

export function parse(text: string): Ver | null {
  const t = text.trim();
  if (t.length > 100) return null;
  const s = split(t[0] === 'v' ? t.slice(1) : t);
  if (s?.core.length !== 3 || !s.core.every(okNum)) return null;
  return { n: [+s.core[0], +s.core[1], +s.core[2]], pre: s.pre, build: s.build };
}

export const show = (v: Ver, build = false) =>
  v.n.join('.') +
  (v.pre.length ? `-${v.pre.join('.')}` : '') +
  (build && v.build.length ? `+${v.build.join('.')}` : '');

function cmpId(a: string, b: string): number {
  if (a === b) return 0;
  const an = DIGITS.test(a);
  const bn = DIGITS.test(b);
  if (an && bn) return +a === +b ? 0 : +a < +b ? -1 : 1;
  if (an !== bn) return an ? -1 : 1;
  return a < b ? -1 : 1;
}
function cmpIds(a: string[], b: string[]): number {
  for (let i = 0; ; i++) {
    if (i >= a.length) return i >= b.length ? 0 : -1;
    if (i >= b.length) return 1;
    const c = cmpId(a[i], b[i]);
    if (c) return c;
  }
}
const sameCore = (a: Ver, b: Ver) => a.n[0] === b.n[0] && a.n[1] === b.n[1] && a.n[2] === b.n[2];

export function compare(a: Ver, b: Ver): number {
  for (let i = 0; i < 3; i++) if (a.n[i] !== b.n[i]) return a.n[i] < b.n[i] ? -1 : 1;
  if (!a.pre.length || !b.pre.length) return a.pre.length ? -1 : b.pre.length ? 1 : 0;
  return cmpIds(a.pre, b.pre);
}
export const compareBuild = (a: Ver, b: Ver) => compare(a, b) || cmpIds(a.build, b.build);

// ---------- Ranges ----------

function no(m: string): never {
  return refuse(m, 'range');
}
interface Partial3 {
  n: number[];
  pre: string[];
}

function partial(text: string): Partial3 {
  const s = split(text[0] === 'v' ? text.slice(1) : text);
  if (!s || s.core.length > 3) return no(`"${clip(text)}" is not a valid version in a range.`);
  const n: number[] = [];
  let wild = false;
  for (const c of s.core) {
    if (c === 'x' || c === 'X' || c === '*') wild = true;
    else if (!okNum(c)) return no(`"${clip(text)}" is not a valid version in a range.`);
    else if (wild) return no(`"${clip(text)}" has a number after a wildcard.`);
    else n.push(+c);
  }
  if (n.length < 3 && (s.pre.length || s.build.length))
    no(`"${clip(text)}" needs all three numbers before a prerelease or build tag.`);
  return { n, pre: s.pre };
}

const mk = (op: string, a: number, b = 0, c = 0, pre: string[] = []): Cmp => ({
  op,
  v: { n: [a, b, c], pre, build: [] },
});
const none = () => mk('<', 0, 0, 0, ['0']);
const text = (c: Cmp) => (c.op === '=' ? '' : c.op) + show(c.v);

function comparator(op: string, p: Partial3, inc: boolean): Cmp[] {
  const [a, b, c] = p.n;
  const k = p.n.length;
  const z = inc ? ['0'] : [];
  const below = (x: number, y = 0, w = 0) => mk('<', x, y, w, ['0']);
  if (op === '^' || op === '~') {
    if (k === 0) return [];
    const lo = mk('>=', a, b ?? 0, c ?? 0, k === 3 ? p.pre : z);
    if (k === 1) return [lo, below(a + 1)];
    if (op === '~') return [lo, below(a, b + 1)];
    if (a > 0) return [lo, below(a + 1)];
    if (k === 2 || b > 0) return [lo, below(0, b + 1)];
    return [lo, below(0, 0, c + 1)];
  }
  if (k === 3) return [mk(op || '=', a, b, c, p.pre)];
  if (k === 0) return op === '<' || op === '>' ? [none()] : [];
  const next = (o: string, pre: string[]) =>
    k === 1 ? mk(o, a + 1, 0, 0, pre) : mk(o, a, b + 1, 0, pre);
  const lo = (o: string, pre: string[]) => mk(o, a, b ?? 0, 0, pre);
  if (op === '>') return [next('>=', z)];
  if (op === '>=') return [lo('>=', z)];
  if (op === '<') return [lo('<', ['0'])];
  if (op === '<=') return [next('<', ['0'])];
  return [lo('>=', z), next('<', ['0'])];
}

function parseSet(src: string, inc: boolean): Cmp[] {
  const s = src.trim();
  if (!s) return [];
  const toks = s.split(' ');
  const out: Cmp[] = [];
  if (toks.length === 3 && toks[1] === '-') {
    const f = partial(toks[0]);
    const t = partial(toks[2]);
    const z = inc ? ['0'] : [];
    if (f.n.length) out.push(mk('>=', f.n[0], f.n[1] ?? 0, f.n[2] ?? 0, f.pre.length ? f.pre : z));
    if (t.n.length === 3) {
      if (inc && !t.pre.length) out.push(mk('<', t.n[0], t.n[1], t.n[2] + 1, ['0']));
      else out.push(mk('<=', t.n[0], t.n[1], t.n[2], t.pre));
    } else if (t.n.length) out.push(...comparator('<=', t, inc));
  } else {
    const joined = s.replace(/(^| )(<=|>=|<|>|=|~>|~|\^) /g, '$1$2').split(' ');
    for (const tok of joined) {
      if (tok === '-') no('A hyphen range stands alone, as in 1.2.3 - 2.0.0.');
      const m = /^(<=|>=|<|>|=|~>|~|\^)/.exec(tok);
      const raw = m ? m[1] : '';
      out.push(...comparator(raw === '~>' ? '~' : raw, partial(tok.slice(raw.length)), inc));
    }
  }
  const floor = inc ? '>=0.0.0-0' : '>=0.0.0';
  const seen = new Map<string, Cmp>();
  for (const c of out) {
    const k = text(c);
    if (k === '<0.0.0-0') return [c];
    if (k !== floor) seen.set(k, c);
  }
  return [...seen.values()];
}

export type Range = Cmp[][];

export function parseRange(src: string, inc: boolean): Range {
  const raw = src.trim().replace(/\s+/g, ' ');
  if (/^(latest|next|file:|git|http|workspace:|npm:|github:)/.test(raw) || raw.includes('/'))
    no('Tags, paths, and URLs are not version ranges. Give a range such as ^1.2.3.');
  if (raw.includes(',')) no('Separate comparators with spaces, not commas.');
  let sets = raw.split('||').map((s) => {
    if (!s.trim()) no('Each side of || needs a range. Use * to match any release.');
    return parseSet(s, inc);
  });
  if (sets.length > 1) {
    const live = sets.filter((s) => !(s.length && text(s[0]) === '<0.0.0-0'));
    sets = live.length ? live : [sets[0]];
    if (sets.length > 1 && sets.some((s) => !s.length)) sets = [[]];
  }
  return sets;
}

export const showRange = (r: Range) => r.map((s) => s.map(text).join(' ') || '*').join(' || ');

function holds(c: Cmp, v: Ver) {
  const d = compare(v, c.v);
  switch (c.op) {
    case '<':
      return d < 0;
    case '<=':
      return d <= 0;
    case '>':
      return d > 0;
    case '>=':
      return d >= 0;
    default:
      return d === 0;
  }
}

/** 'yes', 'no', or 'pre' when only the prerelease rule keeps it out. */
export function test(r: Range, v: Ver, inc: boolean): 'yes' | 'no' | 'pre' {
  let held = false;
  for (const s of r) {
    if (!s.every((c) => holds(c, v))) continue;
    if (inc || !v.pre.length || s.some((c) => c.v.pre.length && sameCore(c.v, v))) return 'yes';
    held = true;
  }
  return held ? 'pre' : 'no';
}

// ---------- Bumping ----------

export const BUMPS = [
  'major',
  'minor',
  'patch',
  'premajor',
  'preminor',
  'prepatch',
  'prerelease',
  'release',
] as const;
export type Bump = (typeof BUMPS)[number];

export function bump(v: Ver, kind: Bump, id: string): Ver | null {
  let [a, b, c] = v.n;
  let pre = v.pre.slice();
  const had = pre.length > 0;
  const next = (): string[] => {
    let p = pre.slice();
    if (!p.length) p = ['0'];
    else {
      let i = p.length - 1;
      while (i >= 0 && !DIGITS.test(p[i])) i--;
      if (i >= 0) p[i] = String(+p[i] + 1);
      else p.push('0');
    }
    if (id) {
      const ids = id.split('.');
      const same = ids.length <= p.length && ids.every((x, i) => cmpId(x, p[i]) === 0);
      if (!same || unnumbered(p[ids.length])) p = [...ids, '0'];
    }
    return p;
  };
  switch (kind) {
    case 'major':
      if (b || c || !had) a++;
      b = c = 0;
      pre = [];
      break;
    case 'minor':
      if (c || !had) b++;
      c = 0;
      pre = [];
      break;
    case 'patch':
      if (!had) c++;
      pre = [];
      break;
    case 'release':
      if (!had) return null;
      pre = [];
      break;
    case 'premajor':
      a++;
      b = c = 0;
      pre = [];
      pre = next();
      break;
    case 'preminor':
      b++;
      c = 0;
      pre = [];
      pre = next();
      break;
    case 'prepatch':
      c++;
      pre = [];
      pre = next();
      break;
    case 'prerelease':
      if (!had) c++;
      pre = next();
      break;
  }
  return { n: [a, b, c], pre, build: [] };
}
// node-semver uses isNaN here, which treats a lone hyphen as a number.
function unnumbered(x: string | undefined) {
  return x === undefined || Number.isNaN(Number(x));
}
