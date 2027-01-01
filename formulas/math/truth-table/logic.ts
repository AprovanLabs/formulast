import { refuse } from 'formulast';

export type Bin = 'and' | 'or' | 'xor' | 'nand' | 'nor' | 'imp' | 'iff';
export type Tree =
  | { op: 'const'; v: boolean }
  | { op: 'var'; name: string }
  | { op: 'not'; a: Tree }
  | { op: Bin; a: Tree; b: Tree };

type Sym = Bin | 'not' | 'post' | '(' | ')';
type Tok =
  | { t: 'op'; v: Sym; at: number }
  | { t: 'id'; v: string; at: number }
  | { t: 'const'; v: boolean; at: number };

const WORDS = new Map<string, Sym>([
  ['not', 'not'],
  ['and', 'and'],
  ['or', 'or'],
  ['xor', 'xor'],
  ['eor', 'xor'],
  ['nand', 'nand'],
  ['nor', 'nor'],
  ['xnor', 'iff'],
  ['nxor', 'iff'],
  ['implies', 'imp'],
  ['iff', 'iff'],
  ['eqv', 'iff'],
  ['equiv', 'iff'],
]);
const CONSTS = new Map([
  ['true', true],
  ['false', false],
  ['1', true],
  ['0', false],
]);
const SYMBOLS: [string, Sym][] = [
  ['<->', 'iff'],
  ['<=>', 'iff'],
  ['<-->', 'iff'],
  ['↔', 'iff'],
  ['⇔', 'iff'],
  ['⟷', 'iff'],
  ['⟺', 'iff'],
  ['≡', 'iff'],
  ['===', 'iff'],
  ['==', 'iff'],
  ['=', 'iff'],
  ['~^', 'iff'],
  ['⊙', 'iff'],
  ['-->', 'imp'],
  ['->', 'imp'],
  ['=>', 'imp'],
  ['==>', 'imp'],
  ['>>', 'imp'],
  ['→', 'imp'],
  ['⇒', 'imp'],
  ['⟶', 'imp'],
  ['⟹', 'imp'],
  ['⊃', 'imp'],
  ['!==', 'xor'],
  ['!=', 'xor'],
  ['<>', 'xor'],
  ['≠', 'xor'],
  ['≢', 'xor'],
  ['⊕', 'xor'],
  ['⊻', 'xor'],
  ['^', 'xor'],
  ['&&', 'and'],
  ['&', 'and'],
  ['∧', 'and'],
  ['⋀', 'and'],
  ['/\\', 'and'],
  ['*', 'and'],
  ['·', 'and'],
  ['⋅', 'and'],
  ['•', 'and'],
  ['.', 'and'],
  ['×', 'and'],
  ['||', 'or'],
  ['|', 'or'],
  ['∨', 'or'],
  ['⋁', 'or'],
  ['\\/', 'or'],
  ['+', 'or'],
  ['↑', 'nand'],
  ['⊼', 'nand'],
  ['↓', 'nor'],
  ['⊽', 'nor'],
  ['!', 'not'],
  ['~', 'not'],
  ['¬', 'not'],
  ['￢', 'not'],
  ['∼', 'not'],
  ["'", 'post'],
  ['’', 'post'],
  ['′', 'post'],
  ['(', '('],
  ['[', '('],
  ['{', '('],
  [')', ')'],
  [']', ')'],
  ['}', ')'],
];
SYMBOLS.sort((a, b) => b[0].length - a[0].length);
const FIRST = new Map<string, [string, Sym][]>();
for (const s of SYMBOLS) FIRST.set(s[0][0], [...(FIRST.get(s[0][0]) ?? []), s]);

const WORD = /[A-Za-z0-9_\u0370-\u03ff]+/y;

function tokenize(src: string, fail: (m: string) => never): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  outer: while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    WORD.lastIndex = i;
    const w = WORD.exec(src);
    if (w) {
      const low = w[0].toLowerCase();
      const op = WORDS.get(low);
      const c = CONSTS.get(low);
      if (op) out.push({ t: 'op', v: op, at: i });
      else if (c !== undefined) out.push({ t: 'const', v: c, at: i });
      else {
        if (/^[0-9]/.test(low))
          fail(
            `"${w[0].slice(0, 20)}" is not a variable name. Start names with a letter; 0 and 1 mean false and true.`,
          );
        if (w[0].length > 20) fail('Keep variable names to 20 characters.');
        out.push({ t: 'id', v: w[0], at: i });
      }
      i += w[0].length;
      continue;
    }
    for (const [s, v] of FIRST.get(ch) ?? [])
      if (src.startsWith(s, i)) {
        out.push({ t: 'op', v, at: i });
        i += s.length;
        continue outer;
      }
    fail(`Unexpected "${String.fromCodePoint(src.codePointAt(i)!)}" at position ${i + 1}.`);
  }
  return out;
}

const LEVELS: Sym[][] = [['iff'], ['imp'], ['or', 'nor'], ['xor'], ['and', 'nand']];

export function parseLogic(src: string, field: string): Tree {
  const fail = (m: string): never => refuse(m, field);
  const toks = tokenize(src, fail);
  if (!toks.length) fail('Enter a logic expression such as A and not B.');
  let i = 0;
  let depth = 0;
  const is = (v: Sym) => toks[i]?.t === 'op' && toks[i].v === v;
  const oops = (m = 'Unexpected'): never =>
    i < toks.length
      ? fail(
          `${m} "${src.slice(toks[i].at, toks[i].at + 8).trim()}" at position ${toks[i].at + 1}.`,
        )
      : fail('The expression ends too soon.');

  const level = (k: number): Tree => {
    if (k === LEVELS.length) return unary();
    let a = level(k + 1);
    for (;;) {
      if (k === LEVELS.length - 1 && joined()) {
        a = { op: 'and', a, b: unary() };
        continue;
      }
      if (toks[i]?.t !== 'op' || !LEVELS[k].includes(toks[i].v as Sym)) break;
      const op = toks[i++].v as Bin;
      // Implication groups from the right.
      a = { op, a, b: op === 'imp' ? deeper(() => level(k)) : level(k + 1) };
    }
    return a;
  };
  const deeper = (fn: () => Tree): Tree => {
    if (++depth > 60) fail('The expression is nested too deeply.');
    const r = fn();
    depth--;
    return r;
  };
  const unary = (): Tree => {
    if (is('not')) {
      i++;
      return { op: 'not', a: deeper(unary) };
    }
    return atom();
  };
  // Side-by-side terms mean AND when a bracket or prime separates them, as in (A+B)(C+D).
  const joined = (): boolean => {
    const prev = toks[i - 1];
    const next = toks[i];
    if (!next || (next.t === 'op' && next.v !== '(' && next.v !== 'not')) return false;
    if ((prev.t === 'op' && (prev.v === ')' || prev.v === 'post')) || is('(')) return true;
    return oops('Expected an operator such as AND before');
  };
  const atom = (): Tree => {
    const t = toks[i];
    let a: Tree;
    if (!t) return oops();
    if (t.t === 'id') a = { op: 'var', name: t.v };
    else if (t.t === 'const') a = { op: 'const', v: t.v };
    else if (t.v === '(') {
      i++;
      a = deeper(() => level(0));
      if (!is(')')) oops('Expected ")" before');
    } else return oops();
    i++;
    while (is('post')) {
      i++;
      a = { op: 'not', a };
    }
    return a;
  };
  const tree = level(0);
  if (i < toks.length) oops();
  return tree;
}

export function variablesOf(t: Tree, out: Set<string>): Set<string> {
  if (t.op === 'var') out.add(t.name);
  else if (t.op === 'not') variablesOf(t.a, out);
  else if (t.op !== 'const') {
    variablesOf(t.a, out);
    variablesOf(t.b, out);
  }
  return out;
}

/** The value of a tree on every row, packed 32 rows to a word. */
function packed(t: Tree, vars: string[], memo: Map<Tree, Int32Array>): Int32Array {
  const hit = memo.get(t);
  if (hit) return hit;
  const n = vars.length;
  const words = Math.max(1, (1 << n) >> 5);
  const out = new Int32Array(words);
  if (t.op === 'const') out.fill(t.v ? -1 : 0);
  else if (t.op === 'var') {
    const k = n - 1 - vars.indexOf(t.name);
    if (k < 5) out.fill([0xaaaaaaaa, 0xcccccccc, 0xf0f0f0f0, 0xff00ff00, 0xffff0000][k] | 0);
    else for (let w = 0; w < words; w++) out[w] = (w >> (k - 5)) & 1 ? -1 : 0;
  } else if (t.op === 'not') {
    const a = packed(t.a, vars, memo);
    for (let w = 0; w < words; w++) out[w] = ~a[w];
  } else {
    const a = packed(t.a, vars, memo);
    const b = packed(t.b, vars, memo);
    for (let w = 0; w < words; w++) {
      const x = a[w];
      const y = b[w];
      out[w] =
        t.op === 'and'
          ? x & y
          : t.op === 'or'
            ? x | y
            : t.op === 'xor'
              ? x ^ y
              : t.op === 'nand'
                ? ~(x & y)
                : t.op === 'nor'
                  ? ~(x | y)
                  : t.op === 'imp'
                    ? ~x | y
                    : ~(x ^ y);
    }
  }
  memo.set(t, out);
  return out;
}

export type Memo = Map<Tree, Int32Array>;

/** Evaluates a tree over every row at once. The first variable is the highest bit of the row. */
export function column(t: Tree, vars: string[], memo: Memo = new Map()): Uint8Array {
  const p = packed(t, vars, memo);
  const out = new Uint8Array(1 << vars.length);
  for (let r = 0; r < out.length; r++) out[r] = (p[r >> 5] >>> (r & 31)) & 1;
  return out;
}

export type Style = 'words' | 'symbols' | 'code';
/** Column headings use short signs that don't wrap. */
type Look = Style | 'short';
const SIGN: Record<Look, Record<Bin | 'not', string>> = {
  short: { not: '!', and: '&', or: '|', xor: '^', nand: 'NAND', nor: 'NOR', imp: '→', iff: '↔' },
  words: {
    not: 'NOT ',
    and: 'AND',
    or: 'OR',
    xor: 'XOR',
    nand: 'NAND',
    nor: 'NOR',
    imp: '->',
    iff: '<->',
  },
  symbols: { not: '¬', and: '∧', or: '∨', xor: '⊕', nand: '↑', nor: '↓', imp: '→', iff: '↔' },
  code: { not: '!', and: '&&', or: '||', xor: '^', nand: 'NAND', nor: 'NOR', imp: '->', iff: '==' },
};
export const constant = (v: boolean, s: Style) => (s === 'code' ? String(v) : v ? 'TRUE' : 'FALSE');
const rank = (op: Bin) => LEVELS.findIndex((l) => l.includes(op));

export function show(t: Tree, s: Look): string {
  const g = SIGN[s];
  if (t.op === 'const') return constant(t.v, s === 'short' ? 'words' : s);
  if (t.op === 'var') return t.name;
  const gap = s === 'short' ? '' : ' ';
  const wrap = (c: Tree, need: boolean) => (need ? `(${show(c, s)})` : show(c, s));
  if (t.op === 'not') return g.not + wrap(t.a, 'b' in t.a);
  const inner = (c: Tree) =>
    'b' in c &&
    (rank(c.op) <= rank(t.op) || c.op === 'nand' || c.op === 'nor') &&
    !(c.op === t.op && c === t.a && (t.op === 'and' || t.op === 'or' || t.op === 'xor'));
  const sp = s === 'short' && g[t.op].length > 1 ? '\u00a0' : gap;
  return `${wrap(t.a, inner(t.a))}${sp}${g[t.op]}${sp}${wrap(t.b, inner(t.b))}`;
}

/** Compound parts below the root, innermost first. */
export function parts(t: Tree, out: Tree[] = []): Tree[] {
  if (t.op === 'not') parts(t.a, out);
  else if ('b' in t) {
    parts(t.a, out);
    parts(t.b, out);
  } else return out;
  out.push(t);
  return out;
}
