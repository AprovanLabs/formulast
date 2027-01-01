// A small parser and evaluator for math people type. It never runs code.
import { LIMITS } from '../core/fields';
import { formatNumber } from '../core/format';
import { Refused, refuse } from '../core/formula';
import { gcd, lcm, mean, median, round, stdev, sum } from '../core/helpers';
import {
  type Dims,
  mixDims,
  noDims,
  powDims,
  type Spin,
  sameDims,
  siName,
  spinFactor,
  spinOf,
  spinPower,
  type Unit,
  unitNamed,
} from './units';

export type Node =
  | { op: 'num'; value: number }
  | { op: 'var'; name: string }
  | { op: 'unit'; name: string }
  | { op: 'neg' | 'not' | 'pct'; a: Node }
  | {
      op:
        | '+'
        | '-'
        | '*'
        | '/'
        | '^'
        | '%'
        | '<'
        | '<='
        | '>'
        | '>='
        | '=='
        | '!='
        | 'and'
        | 'or'
        | 'to';
      a: Node;
      b: Node;
    }
  | { op: 'if'; c: Node; a: Node; b: Node }
  | { op: 'call'; name: string; args: Node[] };

/** A value in SI base units with its dimensions. */
export interface Quantity {
  value: number;
  dims: Dims;
  /** The unit it was written in or converted to. */
  unit?: Unit & { name: string };
  /** Whether it counts cycles or turns, once its unit no longer says. */
  spin?: Spin;
  /** The power of what spins, when it isn't 1. */
  spinPower?: number;
  /** Set for the difference between two temperatures, which converts without an offset. */
  gap?: true;
  /** Set for a temperature from °C or °F now shown in kelvin. */
  absolute?: true;
}

export interface ExprFunction {
  /** Fewest and most arguments. */
  args: [number, number];
  fn: (...xs: number[]) => number;
}

export interface ExprOptions {
  /** The input to blame for mistakes. */
  field?: string;
  /** Names the expression may use. Any name is allowed when left out. */
  variables?: readonly string[];
  /** Extra functions over plain numbers. */
  functions?: Record<string, ExprFunction>;
  /** Read units, as in `3 ft * 20 in to m^2`. */
  units?: boolean;
  /** Allow comparisons and logic, which give 1 or 0. On unless `false`. */
  logic?: boolean;
  /** Trigonometry in degrees for plain numbers. Angles with a unit keep their meaning. */
  degrees?: boolean;
  /** Steps shared by every evaluation of this expression. */
  budget?: { left: number };
}

export interface Expr {
  ast: Node;
  /** Free variables in order of appearance. */
  variables: string[];
  /** Evaluates to a number. With units, the value in SI base units. */
  evaluate(vars?: Record<string, number>): number;
  /** Evaluates keeping units. */
  quantity(vars?: Record<string, number | Quantity>): Quantity;
}

/** A shared allowance of evaluation steps. */
export const budget = (steps = LIMITS.exprSteps) => ({ left: Math.min(steps, LIMITS.exprSteps) });

const CONSTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E, tau: 2 * Math.PI };
const facts = [1];
const fact = (n: number) => {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  while (facts.length <= n) facts.push(facts[facts.length - 1] * facts.length);
  return facts[n];
};
const one = (fn: (x: number) => number): ExprFunction => ({ args: [1, 1], fn });
const two = (fn: (x: number, y: number) => number): ExprFunction => ({ args: [2, 2], fn });
const many = (fn: (xs: number[]) => number, least = 1): ExprFunction => ({
  args: [least, 100],
  fn: (...xs) => fn(xs),
});

const FUNCS: Record<string, ExprFunction> = {
  abs: one(Math.abs),
  sign: one(Math.sign),
  sqrt: one(Math.sqrt),
  cbrt: one(Math.cbrt),
  exp: one(Math.exp),
  ln: one(Math.log),
  log10: one(Math.log10),
  log2: one(Math.log2),
  log: {
    args: [1, 2],
    fn: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)),
  },
  sin: one(Math.sin),
  cos: one(Math.cos),
  tan: one(Math.tan),
  asin: one(Math.asin),
  acos: one(Math.acos),
  atan: one(Math.atan),
  atan2: two(Math.atan2),
  sinh: one(Math.sinh),
  cosh: one(Math.cosh),
  tanh: one(Math.tanh),
  floor: one(Math.floor),
  ceil: one(Math.ceil),
  trunc: one(Math.trunc),
  round: { args: [1, 2], fn: (x, p = 0) => round(x, Math.max(-15, Math.min(15, Math.trunc(p)))) },
  min: many((xs) => Math.min(...xs)),
  max: many((xs) => Math.max(...xs)),
  sum: many(sum),
  avg: many(mean),
  mean: many(mean),
  median: many(median),
  stdev: many((xs) => stdev(xs), 2),
  hypot: many((xs) => Math.hypot(...xs)),
  pow: two(Math.pow),
  mod: two((a, b) => ((a % b) + b) % b),
  clamp: { args: [3, 3], fn: (x, lo, hi) => Math.min(hi, Math.max(lo, x)) },
  gcd: two((a, b) => (Number.isSafeInteger(a) && Number.isSafeInteger(b) ? gcd(a, b) : NaN)),
  lcm: two((a, b) => (Number.isSafeInteger(a) && Number.isSafeInteger(b) ? lcm(a, b) : NaN)),
  fact: one(fact),
};
/** Names of the built-in functions. */
export const FUNCTIONS = [...Object.keys(FUNCS), 'if'];
/** Functions whose arguments and result share one unit. */
const SAME = new Set([
  'abs',
  'min',
  'max',
  'sum',
  'avg',
  'mean',
  'median',
  'stdev',
  'hypot',
  'clamp',
  'mod',
  'floor',
  'ceil',
  'round',
  'trunc',
]);

const has = (o: object, k: string) => Object.hasOwn(o, k);

type Tok = { t: 'num' | 'id' | 'op' | 'end'; v: string; at: number; gap: boolean };

const below = (n: Node): Node[] =>
  n.op === 'call'
    ? n.args
    : n.op === 'if'
      ? [n.c, n.a, n.b]
      : 'b' in n
        ? [n.a, n.b]
        : 'a' in n
          ? [n.a]
          : [];

/** Whether a tree is made of units alone, as `m/s^2` is. */
const unitOnly = (n: Node): boolean =>
  n.op === 'unit' ||
  ((n.op === '*' || n.op === '/') && unitOnly(n.a) && unitOnly(n.b)) ||
  (n.op === '^' && unitOnly(n.a) && (n.b.op === 'num' || (n.b.op === 'neg' && n.b.a.op === 'num')));

const ALIAS: Record<string, string> = {
  '×': '*',
  '·': '*',
  '÷': '/',
  '−': '-',
  '–': '-',
  '≤': '<=',
  '≥': '>=',
  '≠': '!=',
  '&&': 'and',
  '||': 'or',
  '!': 'not',
  '=': '==',
  '[': '(',
  ']': ')',
};

function tokenize(src: string, fail: (m: string) => never): Tok[] {
  const out: Tok[] = [];
  const re =
    /(\s*)(?:((?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)|(\$|[A-Za-z_πµμΩ°][A-Za-z0-9_πµμΩ]*)|(\*\*|<=|>=|==|!=|<>|&&|\|\||[-+*/^%(),<>!=?:[\]×·÷−–≤≥≠²³√]))/y;
  let i = 0;
  while (i < src.length) {
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) {
      if (!src.slice(i).trim()) break;
      const rest = src.slice(i).trimStart();
      return fail(`Unexpected "${rest[0]}" at position ${src.length - rest.length + 1}.`);
    }
    const at = i + m[1].length;
    const gap = m[1].length > 0;
    if (m[2]) out.push({ t: 'num', v: m[2], at, gap });
    else if (m[3]) {
      const w = m[3];
      if (w === 'and' || w === 'or' || w === 'not') out.push({ t: 'op', v: w, at, gap });
      else out.push({ t: 'id', v: w, at, gap });
    } else {
      const o = m[4];
      if (o === '²' || o === '³')
        out.push(
          { t: 'op', v: '^', at, gap },
          { t: 'num', v: o === '²' ? '2' : '3', at, gap: false },
        );
      else
        out.push({ t: 'op', v: o === '**' ? '^' : o === '<>' ? '!=' : (ALIAS[o] ?? o), at, gap });
    }
    i = re.lastIndex;
  }
  out.push({ t: 'end', v: '', at: src.length, gap: false });
  return out;
}

const COMPARES = ['<', '<=', '>', '>=', '==', '!='];

/** How deep a tree goes. */
function height(n: Node): number {
  let h = 0;
  for (const c of below(n)) h = Math.max(h, height(c));
  return h + 1;
}

const size = (n: Node): number => below(n).reduce((t, c) => t + size(c), 1);

/** Parses an expression, refusing with a readable message when it can't. */
export function parse(src: string, o: ExprOptions = {}): Expr {
  try {
    return build(src, o);
  } catch (e) {
    if (!(e instanceof Refused) && /stack/i.test(String((e as Error)?.message)))
      refuse('The expression is too complex.', o.field);
    throw e;
  }
}

function build(src: string, o: ExprOptions): Expr {
  const fail = (m: string): never => refuse(m, o.field);
  if (src.length > LIMITS.exprChars)
    fail(`Keep the expression under ${LIMITS.exprChars} characters.`);
  const toks = tokenize(src, fail);
  if (toks.length === 1) fail('Enter an expression.');
  let i = 0;
  let depth = 0;
  const vars: string[] = [];
  /** Numbers written as `pi` or `tau`. */
  const pis = new WeakSet<Node>();
  /** Amounts written as a tight fraction, such as `1/3 cup`. */
  const fractions = new WeakSet<Node>();
  const peek = (k = 0) => toks[Math.min(i + k, toks.length - 1)];
  const is = (v: string) => peek().t === 'op' && peek().v === v;
  const eat = (v: string) => {
    if (!is(v)) return false;
    i++;
    return true;
  };
  const need = (v: string) => eat(v) || oops(`Expected "${v}"`);
  const oops = (m?: string): never => {
    const t = peek();
    if (t.t === 'end') return fail(m ? `${m} at the end.` : 'The expression ends too soon.');
    return fail(`${m ?? 'Unexpected'} ${m ? 'before ' : ''}"${t.v}" at position ${t.at + 1}.`);
  };
  const func = (n: string) =>
    o.functions && has(o.functions, n) ? o.functions[n] : has(FUNCS, n) ? FUNCS[n] : undefined;
  const declared = (n: string) => !!o.variables?.includes(n);
  const logic = () => o.logic === false && fail('Comparisons and logic are not allowed here.');
  const deeper = <T>(fn: () => T): T => {
    if (++depth > LIMITS.exprDepth) fail('The expression is nested too deeply.');
    const r = fn();
    depth--;
    return r;
  };

  // In unit mode, `m2` and `ft2` mean squared units.
  const unitNode = (n: string): Node | null => {
    if (!o.units || declared(n)) return null;
    if (unitNamed(n)) return { op: 'unit', name: n };
    const m = /^([A-Za-z]+)([23])$/.exec(n);
    return m && unitNamed(m[1])
      ? { op: '^', a: { op: 'unit', name: m[1] }, b: { op: 'num', value: +m[2] } }
      : null;
  };
  const startsValue = () => {
    const t = peek();
    if (t.t === 'num' || is('(') || is('√')) return true;
    return t.t === 'id' && !(o.units && (t.v === 'to' || (t.v === 'in' && converts())));
  };
  const isUnitAt = (k: number) => {
    const t = peek(k);
    return t.t === 'id' && !has(CONSTS, t.v) && !!unitNode(t.v);
  };
  // "5 km in miles" converts; "20 in" is inches.
  const converts = () => {
    const n = peek(1);
    if (n.t !== 'id' || n.v === 'to' || n.v === 'per' || !unitNode(n.v)) return false;
    if (n.v !== 'in') return true;
    // "1 m in in" converts to inches.
    const before = toks[i - 1];
    return !!before && !(before.t === 'num' && toks[i - 2]?.v !== '^');
  };

  const level =
    (ops: string[], next: () => Node, isLogic = false) =>
    (): Node => {
      let a = next();
      for (;;) {
        const t = peek();
        if (t.t !== 'op' || !ops.includes(t.v)) return a;
        if (isLogic) logic();
        i++;
        a = { op: t.v as '+', a, b: next() };
      }
    };

  const expr = (): Node =>
    deeper(() => {
      let a = or();
      if (eat('?')) {
        logic();
        const b = expr();
        need(':');
        return { op: 'if', c: a, a: b, b: expr() };
      }
      while (
        o.units &&
        peek().t === 'id' &&
        (peek().v === 'to' || (peek().v === 'in' && converts()))
      ) {
        i++;
        a = { op: 'to', a, b: target() };
      }
      return a;
    });

  const primary = (): Node => {
    const t = peek();
    if (t.t === 'num') {
      i++;
      return { op: 'num', value: Number(t.v) };
    }
    if (eat('(')) {
      const a = expr();
      need(')');
      return a;
    }
    if (eat('√')) return { op: 'call', name: 'sqrt', args: [power()] };
    if (t.t !== 'id') return oops();
    i++;
    const n = t.v;
    if (o.units && n === '$') {
      // "100 $", "(2 + 3) $ - 1", and "$/h" name the unit itself.
      const prev = toks[i - 2];
      const after =
        !!prev &&
        (prev.t === 'num' ||
          (prev.t === 'op' && prev.v === ')') ||
          (prev.t === 'id' && !['to', 'in', 'per', 'of'].includes(prev.v)));
      if (after || !(peek().t === 'num' || is('(') || is('-'))) return { op: 'unit', name: '$' };
      const amount = unary();
      return { op: '*', a: amount, b: { op: 'unit', name: '$' } };
    }
    if (is('(') && !declared(n) && (n === 'if' || func(n) || !unitNode(n))) {
      i++;
      const args: Node[] = [];
      if (!eat(')')) {
        do args.push(expr());
        while (eat(','));
        need(')');
      }
      if (n === 'if') {
        logic();
        if (args.length !== 3) fail('if takes 3 arguments: a condition and two results.');
        return { op: 'if', c: args[0], a: args[1], b: args[2] };
      }
      const fn = func(n) ?? fail(`Unknown function "${n.slice(0, 30)}".`);
      const [lo, hi] = fn.args;
      if (args.length < lo || args.length > hi)
        fail(
          `${n} takes ${lo === hi ? lo : hi >= 100 ? `at least ${lo}` : `${lo} to ${hi}`} argument${hi === 1 ? '' : 's'}.`,
        );
      return { op: 'call', name: n, args };
    }
    if (!declared(n) && has(CONSTS, n)) {
      const c: Node = { op: 'num', value: CONSTS[n] };
      if (n !== 'e') pis.add(c);
      return c;
    }
    const u = unitNode(n);
    if (u) return u;
    if (o.variables && !declared(n))
      fail(
        `Unknown ${o.units ? 'unit or name' : 'name'} "${n.slice(0, 30)}".${o.variables.length ? ` Use ${o.variables.slice(0, 10).join(', ')}.` : ''}`,
      );
    if (n === '__proto__' || n === 'constructor') fail(`"${n}" can't be used as a name.`);
    if (!vars.includes(n)) vars.push(n);
    return { op: 'var', name: n };
  };

  const postfix = (): Node => {
    let a = primary();
    for (;;) {
      if (is('%')) {
        const n = peek(1);
        // "10 % 3" and "a % (b + 1)" are remainders; "10% + 5" and "10% of 50" are percentages.
        // A sign after it starts a remainder only when spaced like "a % -3".
        const signedNext =
          peek().gap &&
          n.gap &&
          (opAt(1, '-') || opAt(1, '+')) &&
          !peek(2).gap &&
          peek(2).t !== 'end';
        if (
          n.t === 'num' ||
          opAt(1, '(') ||
          opAt(1, '√') ||
          signedNext ||
          (n.t === 'id' && n.v !== 'of' && !(o.units && n.v === 'to'))
        )
          return a;
        i++;
        a = { op: 'pct', a };
        if (peek().t === 'id' && peek().v === 'of') {
          i++;
          a = { op: '*', a, b: unary() };
        }
      } else if (is('not') && !peek().gap && src[peek().at] === '!') {
        i++;
        a = { op: 'call', name: 'fact', args: [a] };
      } else return a;
    }
  };
  const power = (): Node => {
    const a = postfix();
    return eat('^') ? { op: '^', a, b: deeper(exponent) } : a;
  };
  const signed = (next: () => Node): Node => {
    if (eat('-')) return { op: 'neg', a: deeper(() => signed(next)) };
    if (eat('+')) return deeper(() => signed(next));
    return next();
  };
  const exponent = () => signed(power);
  const unary = () => signed(() => (o.units && measured()) || power());

  const whole = (k: number) => peek(k).t === 'num' && /^\d+$/.test(peek(k).v);
  const opAt = (k: number, v: string) => peek(k).t === 'op' && peek(k).v === v;
  /** Whether a tight fraction such as `1/3` starts at `k`. */
  const fractionAt = (k: number) =>
    whole(k) && opAt(k + 1, '/') && !peek(k + 1).gap && whole(k + 2) && !peek(k + 2).gap;
  const fraction = (): Node => {
    const a: Node = { op: 'num', value: Number(peek().v) };
    const b: Node = { op: 'num', value: Number(peek(2).v) };
    i += 3;
    return { op: '/', a, b };
  };
  /** A unit that continues a group of units. */
  const joins = (k: number) => {
    if (!isUnitAt(k) || opAt(k + 1, '(')) return false;
    const w = peek(k).v;
    return w !== 'to' && w !== 'per' && !(w === 'in' && isUnitAt(k + 1));
  };
  const dot = () => is('*') && src[peek().at] === '·' && !peek().gap && !peek(1).gap;
  /** The index after a parenthesized group of units, or -1. */
  const groupEnd = (k: number) => {
    if (!opAt(k, '(')) return -1;
    let any = false;
    let open = 1;
    for (let j = k + 1; j < k + 40; j++) {
      const t = peek(j);
      if (opAt(j, ')')) {
        if (--open === 0) return any ? j + 1 : -1;
      } else if (opAt(j, '(')) open++;
      else if (isUnitAt(j)) any = true;
      else if (!(t.t === 'num' || (t.t === 'op' && '*/^-'.includes(t.v)))) return -1;
    }
    return -1;
  };
  const part = (): Node => {
    if (groupEnd(0) < 0) return power();
    i++;
    const u = deeper(() => {
      let u = part();
      for (;;) {
        if (eat('*')) u = { op: '*', a: u, b: part() };
        else if (eat('/')) u = { op: '/', a: u, b: part() };
        else if (isUnitAt(0)) u = { op: '*', a: u, b: power() };
        else return u;
      }
    });
    need(')');
    return eat('^') ? { op: '^', a: u, b: deeper(exponent) } : u;
  };
  /** The units after an amount: `m/s^2`, `J/kg·K`, `N m`, `W/(m K)`. */
  const unitGroup = (): Node => {
    let u = power();
    for (;;) {
      const tight = is('/') && !peek().gap && !peek(1).gap;
      if (tight && (joins(1) || groupEnd(1) > 0)) {
        i++;
        let d = part();
        // "J/kg·K" divides by both, but "km/h·h" multiplies by hours.
        const under = dimsOf(d);
        while (dot() && joins(1)) {
          const next = dimsOf(unitNode(peek(1).v)!);
          if (under && next && sameDims(under, next)) break;
          i++;
          d = { op: '*', a: d, b: power() };
        }
        u = { op: '/', a: u, b: d };
      } else if (is('*') && !peek().gap && !peek(1).gap && (joins(1) || groupEnd(1) > 0)) {
        i++;
        u = { op: '*', a: u, b: part() };
      } else if (joins(0) && peek().v !== '$') u = { op: '*', a: u, b: power() };
      else return u;
    }
  };
  const amountAt = (k: number) =>
    (peek(k).t === 'num' && isUnitAt(k + 1) && !opAt(k + 2, '(') && peek(k + 1).v !== 'to') ||
    (fractionAt(k) && joins(k + 3)) ||
    (whole(k) && peek(k + 1).gap && fractionAt(k + 1) && joins(k + 4));
  /** An amount with its units, such as `9.81 m/s^2`, `1/3 cup`, or `5 ft 3 in`. */
  const measured = (): Node | null => {
    if (!amountAt(0)) return null;
    const single = (): Node => {
      let a: Node;
      const tight = fractionAt(0);
      if (tight) a = fraction();
      else if (peek(1).t === 'num') {
        const w: Node = { op: 'num', value: Number(peek().v) };
        i++;
        a = { op: '+', a: w, b: fraction() };
      } else a = primary();
      const m: Node = { op: '*', a, b: unitGroup() };
      if (tight) fractions.add(m);
      return m;
    };
    let a = single();
    while (peek().gap && amountAt(0)) a = { op: '+', a, b: single() };
    return a;
  };

  // "100 km / 2 h" divides by two hours.
  const divisor = (): Node => {
    const counted = o.units && peek().t === 'num' && peek(1).t === 'id' && !!unitNode(peek(1).v);
    const b = unary();
    return counted && startsValue() ? { op: '*', a: b, b: power() } : b;
  };
  const product = (): Node => {
    let a = unary();
    for (;;) {
      if (eat('*')) a = { op: '*', a, b: unary() };
      else if (eat('/')) a = { op: '/', a, b: divisor() };
      else if (eat('%')) a = { op: '%', a, b: unary() };
      else if (o.units && peek().t === 'id' && peek().v === 'per') {
        i++;
        a = { op: '/', a, b: divisor() };
      } else if (startsValue() && peek().t !== 'num') a = { op: '*', a, b: power() };
      else if (o.units && peek().t === 'num' && peek().gap && a.op === '*') {
        // "x m 3 in"
        const b = (o.units && measured()) || power();
        const c = startsValue() ? { op: '*' as const, a: b, b: power() } : b;
        a = { op: '+', a, b: c };
      } else return a;
    }
  };
  /** What follows `to`: a group of units, or any expression. */
  const target = (): Node => {
    if (!joins(0) && groupEnd(0) < 0) return product();
    const from = i;
    let u = is('(') ? part() : unitGroup();
    if (is('(') || is('/') || is('*') || is('^') || startsValue()) {
      i = from;
      u = product();
    }
    return u;
  };
  const sumOf = level(['+', '-'], product);
  /** `a < b < c` means `a < b and b < c`. */
  const compare = (): Node => {
    let a = sumOf();
    let all: Node | undefined;
    let grown = 0;
    for (;;) {
      const t = peek();
      if (t.t !== 'op' || !COMPARES.includes(t.v)) return all ?? a;
      logic();
      i++;
      const b = sumOf();
      const one: Node = { op: t.v as '<', a, b };
      if (all) {
        // The shared middle is counted again, so nested chains can't grow without bound.
        grown += size(a);
        if (grown > LIMITS.exprChars) fail('The expression is too long. Split it into parts.');
      }
      all = all ? { op: 'and', a: all, b: one } : one;
      a = b;
    }
  };
  const not = (): Node => {
    if (eat('not')) {
      logic();
      return { op: 'not', a: deeper(not) };
    }
    return compare();
  };
  const and = level(['and'], not, true);
  const or = level(['or'], and, true);

  const ast = expr();
  if (peek().t !== 'end') oops();
  if (toks.length > LIMITS.exprHeight && height(ast) > LIMITS.exprHeight)
    fail('The expression is too long. Split it into parts.');

  const work = o.budget ?? budget();
  const spend = (cost = 1) => {
    work.left -= cost;
    if (work.left < 0)
      fail('This expression takes too much work. Simplify it or use fewer samples.');
  };
  const rad = o.degrees ? Math.PI / 180 : 1;
  const custom = (n: string) => !!o.functions && has(o.functions, n);
  const apply = (n: string, xs: number[], k = rad) => {
    const fn = func(n)!;
    if (n === 'gcd' || n === 'lcm') spend(2);
    else if (n === 'median' || n === 'stdev') spend(xs.length);
    if (k !== 1 && !custom(n)) {
      if (n === 'sin' || n === 'cos' || n === 'tan') return fn.fn(xs[0] * k);
      if (n === 'asin' || n === 'acos' || n === 'atan' || n === 'atan2') return fn.fn(...xs) / k;
    }
    return fn.fn(...xs);
  };
  const missing = (n: string) => fail(`"${n.slice(0, 30)}" has no value.`);

  const num = (n: Node, v: Record<string, number>): number => {
    spend();
    switch (n.op) {
      case 'num':
        return n.value;
      case 'var':
        return has(v, n.name) ? v[n.name] : missing(n.name);
      case 'neg':
        return -num(n.a, v);
      case 'not':
        return num(n.a, v) ? 0 : 1;
      case 'pct':
        return num(n.a, v) / 100;
      case 'if':
        return num(n.c, v) ? num(n.a, v) : num(n.b, v);
      case 'call':
        return apply(
          n.name,
          n.args.map((x) => num(x, v)),
        );
      case 'and':
        return num(n.a, v) && num(n.b, v) ? 1 : 0;
      case 'or':
        return num(n.a, v) || num(n.b, v) ? 1 : 0;
      case '+':
      case '-': {
        const a = num(n.a, v);
        const b = num(n.b, v) * (n.b.op === 'pct' ? a : 1);
        return n.op === '+' ? a + b : a - b;
      }
      case 'unit':
      case 'to':
        return fail('Units are not allowed here.');
      default:
        return binary(n.op, num(n.a, v), num(n.b, v));
    }
  };

  const plain = (value: number): Quantity => ({ value, dims: noDims() });
  const isPlain = (q: Quantity) => q.dims.every((d) => d === 0);
  const show = (q: Quantity) => q.unit?.name ?? (siName(q.dims) || 'a plain number');
  const match = (a: Quantity, b: Quantity, what: string) => {
    if (!sameDims(a.dims, b.dims)) fail(`Can't ${what} ${show(a)} and ${show(b)}.`);
  };
  const bare = (q: Quantity, what: string) => {
    if (!isPlain(q)) fail(`${what} needs a plain number, not ${show(q)}.`);
    return q.value;
  };
  const si = (value: number, dims: Dims): Quantity =>
    dims.every((d) => Math.abs(d) < 1e-9) ? plain(value) : { value, dims };

  const shift = (q: Quantity) => q.unit?.offset ?? 0;
  /** `b` on the scale of `a`, so that °C and °F line up. */
  const onto = (a: Quantity, b: Quantity) => b.value + (shift(b) - shift(a));
  const spin = (q: Quantity) => q.spin ?? (q.unit ? spinOf(q.unit.name) : undefined);
  const powerOf = (q: Quantity) =>
    q.spinPower ?? (q.spin || !q.unit ? 1 : spinPower(q.unit.name) || 1);
  /** The factor that puts `b` on the terms of `a`. */
  const turning = (a: Quantity, b: Quantity) => {
    const [x, y] = [spin(a), spin(b)];
    if (!x || !y || x === y) return 1;
    if (x === 'degrees' || y === 'degrees') {
      if (!isPlain(a) || !isPlain(b)) return 1;
      return x === 'degrees' ? 1 / rad : rad;
    }
    return spinFactor(y, x, powerOf(a));
  };
  const spun = (q: Quantity, how: Spin | undefined, k = 1): Quantity => {
    const { spin: _s, spinPower: _p, ...rest } = q;
    if (!how || Math.abs(k) < 1e-9) return rest;
    const named = rest.unit ? spinOf(rest.unit.name) : undefined;
    if (named === how && (spinPower(rest.unit!.name) || 1) === k) return rest;
    return k === 1 ? { ...rest, spin: how } : { ...rest, spin: how, spinPower: k };
  };
  /** A product or quotient of two quantities, at least one with dimensions. */
  const mixed = (a: Quantity, b: Quantity, sign: number): Quantity => {
    const y = b.value * turning(a, b);
    const r = si(sign > 0 ? a.value * y : a.value / y, mixDims(a.dims, b.dims, sign));
    const [x, z] = [spin(a), spin(b)];
    const how = x && x !== 'degrees' ? x : z && z !== 'degrees' ? z : undefined;
    if (!how) return r;
    const k =
      (x && x !== 'degrees' ? powerOf(a) : 0) + (z && z !== 'degrees' ? sign * powerOf(b) : 0);
    return spun(r, how, k);
  };
  const turns = (text: string) => /(^|[^A-Za-z])(rpm|rev|turns?)($|[^A-Za-z])/.test(text);
  const RATE = unitNamed('Hz')!.dims;
  const hasPi = (n: Node): boolean => pis.has(n) || below(n).some(hasPi);
  /** `2*pi*50 Hz` is the angular frequency, so the 2π is already counted. */
  const omega = (n: Node, k: number, q: Quantity) =>
    Math.abs(k / (2 * Math.PI) - 1) < 1e-9 &&
    spin(q) === 'cycles' &&
    powerOf(q) === 1 &&
    sameDims(q.dims, RATE) &&
    hasPi(n);
  /** The number already applied in `50 Hz * 2`, so that `* pi` after it still counts. */
  const applied = (n: Node) =>
    n.op !== '*' || unitOnly(n.b)
      ? 1
      : n.b.op === 'num'
        ? n.b.value
        : n.a.op === 'num'
          ? n.a.value
          : 1;
  const scaled = (q: Quantity, value: number, n: Node, f: Quantity, sign = 1, of?: Node) => {
    const k = sign > 0 ? f.value : 1 / f.value;
    return omega(n, k, q) || (of && omega(n, k * applied(of), q))
      ? spun({ value, dims: q.dims }, 'angle')
      : { ...q, value };
  };
  /** A product of two plain values, keeping track of angles. */
  const plainTimes = (a: Quantity, b: Quantity, value: number): Quantity => {
    if (a.unit) return { ...a, value: value * turning(a, b) };
    if (b.unit) return { ...b, value: value * turning(b, a) };
    const s = spin(a) ?? spin(b);
    return s ? spun(plain(value), s) : plain(value);
  };

  const TEMP = unitNamed('K')!.dims;
  const thermal = (q: Quantity) => sameDims(q.dims, TEMP);
  const absolute = (q: Quantity) => !q.gap && (!!q.unit?.offset || !!q.absolute);
  const unshifted = (u: Unit & { name: string }) => ({
    factor: u.factor,
    dims: u.dims,
    name: u.name,
  });
  /** A difference between temperatures, which has no offset. */
  const apart = (q: Quantity): Quantity =>
    thermal(q)
      ? { value: q.value, dims: q.dims, ...(q.unit && { unit: unshifted(q.unit) }), gap: true }
      : q;
  /** Quantities to compare or combine, on the terms of the first. */
  const alike = (xs: Quantity[]): Quantity[] => {
    // Beside a difference, "5 °C" means five degrees of difference.
    const ys = xs.some((x) => x.gap) ? xs.map(apart) : xs;
    const lead = ys.find((x) => spin(x)) ?? ys[0];
    const first = ys[0];
    return ys.map((x) => {
      const v = onto(first, x) * turning(lead, x);
      const r = v === x.value ? x : { ...x, value: v };
      return x === first && lead !== first ? spun(r, spin(lead), powerOf(lead)) : r;
    });
  };
  const near = (x: number, y: number) =>
    Math.abs(x - y) <= 1e-12 * Math.max(1, Math.abs(x), Math.abs(y)) ? x : y;

  const inverse = (n: string, r: Quantity): Quantity =>
    o.degrees && !custom(n) ? { ...r, spin: 'degrees' } : r;

  /** Whether `q` is a speed written in turns, as `60 rpm` is. */
  const inTurns = (q: Quantity) =>
    !!q.unit && turns(q.unit.name) && sameDims(q.dims, RATE) && spin(q) === 'angle';
  /** The reciprocal of a speed in turns is the time one turn takes. */
  const period = (r: Quantity) =>
    spun({ ...r, value: r.value * spinFactor('cycles', 'angle') }, 'cycles', -1);
  const raise = (a: Quantity, k: number, value = a.value ** k, unit = false): Quantity => {
    if (isPlain(a)) return spun(plain(value), spin(a));
    const r = si(value, powDims(a.dims, k));
    return k === -1 && !unit && inTurns(a) ? period(r) : spun(r, spin(a), powerOf(a) * k);
  };

  const qty = (n: Node, v: Record<string, number | Quantity>): Quantity => {
    // Quantities cost several plain steps each.
    spend(4);
    switch (n.op) {
      case 'num':
        return plain(n.value);
      case 'var': {
        if (!has(v, n.name)) return missing(n.name);
        const x = v[n.name];
        return typeof x === 'number' ? plain(x) : x;
      }
      case 'unit': {
        const u = unitNamed(n.name)!;
        return { value: u.factor, dims: u.dims, unit: { ...u, name: n.name } };
      }
      case 'neg': {
        const a = qty(n.a, v);
        return { ...a, value: -a.value };
      }
      case 'not':
        return plain(bare(qty(n.a, v), '"not"') ? 0 : 1);
      case 'pct':
        return plain(bare(qty(n.a, v), 'A percentage') / 100);
      case 'and':
        return plain(bare(qty(n.a, v), '"and"') && bare(qty(n.b, v), '"and"') ? 1 : 0);
      case 'or':
        return plain(bare(qty(n.a, v), '"or"') || bare(qty(n.b, v), '"or"') ? 1 : 0);
      case 'if':
        return bare(qty(n.c, v), 'A condition') ? qty(n.a, v) : qty(n.b, v);
      case 'call': {
        const args = n.args.map((x) => qty(x, v));
        const a = args[0];
        if (args.every(isPlain)) {
          // An angle written with a unit is already in radians.
          const angled =
            (n.name === 'sin' || n.name === 'cos' || n.name === 'tan') && spin(a) === 'angle';
          const keep = !!a && SAME.has(n.name) && args.some((x) => spin(x));
          const ys = keep && n.name !== 'round' && !custom(n.name) ? alike(args) : args;
          const r = plain(
            apply(
              n.name,
              ys.map((x) => x.value),
              angled ? 1 : rad,
            ),
          );
          if (/^a(sin|cos|tan2?)$/.test(n.name)) return inverse(n.name, r);
          if (n.name === 'pow' && a.spin) return spun(r, a.spin);
          return keep ? spun(r, spin(ys[0])) : r;
        }
        if (n.name === 'sqrt' || n.name === 'cbrt')
          return raise(a, n.name === 'sqrt' ? 0.5 : 1 / 3, apply(n.name, [a.value]));
        if (n.name === 'sign') return plain(Math.sign(a.value));
        if (n.name === 'pow') return raise(a, bare(args[1], 'An exponent'));
        if (n.name === 'atan2') {
          match(a, args[1], 'compare');
          const [y, x] = alike(args);
          return inverse(n.name, plain(apply(n.name, [y.value, x.value])));
        }
        if (!SAME.has(n.name) || custom(n.name)) return fail(`${n.name} needs plain numbers.`);
        if (n.name === 'round' || n.name === 'floor' || n.name === 'ceil' || n.name === 'trunc') {
          const k = a.unit?.factor ?? 1;
          const rest = args.slice(1).map((x) => bare(x, n.name));
          return { ...a, value: apply(n.name, [a.value / k, ...rest]) * k };
        }
        for (const x of args) match(a, x, 'combine');
        const raw =
          (n.name === 'sum' || n.name === 'hypot' || n.name === 'mod') && !args.some((x) => x.gap);
        const ys = alike(args);
        const r = {
          ...ys[0],
          value: apply(
            n.name,
            raw ? args.map((x) => x.value * turning(ys[0], x)) : ys.map((x) => x.value),
          ),
        };
        return n.name === 'stdev' ? apart(r) : r;
      }
      default:
        break;
    }
    const a = qty(n.a, v);
    const b = qty(n.b, v);
    switch (n.op) {
      case '+':
      case '-': {
        const k = n.op === '+' ? 1 : -1;
        if (n.b.op === 'pct') return { ...a, value: a.value * (1 + k * b.value) };
        if (a.value === 0 && isPlain(a)) return { ...b, value: k * b.value };
        match(a, b, n.op === '+' ? 'add' : 'subtract');
        if (thermal(a)) {
          if (a.gap || b.gap) {
            if (a.gap && !b.gap) {
              if (k < 0) fail('Put the temperature first when subtracting a difference from it.');
              return { ...b, value: a.value + b.value };
            }
            return { ...a, value: a.value + k * b.value };
          }
          // Subtracting two temperatures gives the gap between them. Kelvin beside °C or °F
          // is itself a difference, and kelvin minus kelvin stays in kelvin.
          if (absolute(a) && absolute(b) && k < 0)
            return apart({ ...a, value: a.value - onto(a, b) });
          if (!absolute(a) && absolute(b) && k > 0) return { ...b, value: a.value + b.value };
          if (!absolute(a) && absolute(b))
            fail('Put the temperature first when subtracting a difference from it.');
        }
        if (!spin(a) && spin(b)) return { ...b, value: a.value + k * b.value };
        return { ...a, value: a.value + k * b.value * turning(a, b) };
      }
      case '*': {
        const [pa, pb] = [isPlain(a), isPlain(b)];
        if (pa && pb) return plainTimes(a, b, a.value * b.value);
        if (pa) return scaled(b, a.value * b.value, n.a, a, 1, n.b);
        if (pb) return scaled(a, a.value * b.value, n.b, b, 1, n.a);
        const r = mixed(a, b, 1);
        return unitOnly(n)
          ? { ...r, unit: { factor: r.value, dims: r.dims, name: unitText(n) } }
          : r;
      }
      case '/': {
        if (isPlain(b)) {
          // "pi/6 rad" is an angle in radians.
          if (isPlain(a) && !spin(a) && spin(b) === 'angle' && n.b.op === '*' && unitOnly(n.b.b))
            return { ...b, value: a.value / b.value };
          const t = turning(a, b);
          // The ratio of two angles is a plain number.
          if (t !== 1) return plain(a.value / (b.value * t));
          return scaled(a, a.value / b.value, n.b, b, -1);
        }
        let r = mixed(a, b, -1);
        if (isPlain(a) && !spin(a) && inTurns(b) && !unitOnly(n.b)) r = period(r);
        if (isPlain(r) || !b.unit || b.value !== b.unit.factor) return r;
        if (a.unit) {
          const under = /[·/]/.test(b.unit.name.replace(/\([^()]*\)\^/g, ''))
            ? `(${b.unit.name})`
            : b.unit.name;
          return {
            ...r,
            unit: {
              factor: a.unit.factor / b.unit.factor,
              dims: r.dims,
              name: `${a.unit.name}/${under}`,
            },
          };
        }
        return r;
      }
      case '^': {
        const k = bare(b, 'An exponent');
        const unit = unitOnly(n.a);
        const r = raise(a, k, a.value ** k, unit);
        return unit && Number.isInteger(k)
          ? { ...r, unit: { factor: r.value, dims: r.dims, name: unitText(n) } }
          : r;
      }
      case 'to': {
        // "1/20 ms to Hz" can only mean one over twenty milliseconds.
        if (
          n.a.op === '*' &&
          n.a.a.op === '/' &&
          fractions.has(n.a) &&
          !sameDims(a.dims, b.dims) &&
          sameDims(powDims(a.dims, -1), b.dims)
        )
          return qty(
            { op: 'to', a: { op: '/', a: n.a.a.a, b: { op: '*', a: n.a.a.b, b: n.a.b } }, b: n.b },
            v,
          );
        match(a, b, 'convert between');
        const u = b.unit ?? { factor: b.value, dims: b.dims, name: print(n.b) };
        if (!(u.factor > 0)) fail('Convert to a unit.');
        if (a.gap) return { value: a.value, dims: b.dims, unit: unshifted(u), gap: true };
        const text = unitText(n.b);
        const into = spinOf(text);
        const from = spin(a);
        const k = into ? (b.spinPower ?? (spinPower(text) || 1)) : powerOf(a);
        const out = { value: a.value, dims: b.dims, unit: u };
        // In degree mode, inverse trigonometry answers in degrees.
        if (from === 'degrees') return spun({ ...out, value: a.value * rad }, into, k);
        if (from && !into) return spun(out, from, k);
        // A rate with no angle in it counts cycles when asked for turns.
        const was = from ?? (into && turns(text) && sameDims(a.dims, RATE) ? 'cycles' : undefined);
        const moved = shift(a) - (u.offset ?? 0);
        const r: Quantity = { ...out, value: a.value * spinFactor(was, into, k) + moved };
        if (absolute(a) && !u.offset) r.absolute = true;
        return into ? spun(r, into, k) : r;
      }
      case '%': {
        match(a, b, 'combine');
        const [x, y] =
          a.gap || b.gap ? alike([a, b]) : [a, { ...b, value: b.value * turning(a, b) }];
        return { ...x, value: x.value % y.value };
      }
      default: {
        match(a, b, 'compare');
        const [x, y] = alike([a, b]);
        return plain(binary(n.op, x.value, y.value === b.value ? y.value : near(x.value, y.value)));
      }
    }
  };

  const e: Expr = {
    ast,
    variables: vars,
    evaluate: (v = {}) => (o.units ? qty(ast, v).value : num(ast, v)),
    quantity: (v = {}) => qty(ast, v),
  };
  parts.set(e, (n) => (o.units ? qty(n, {}).value : num(n, {})));
  return e;
}

/** Evaluates one part of a parsed expression. */
const parts = new WeakMap<Expr, (n: Node) => number>();

/** The dimensions of a group of units, when they can be told without evaluating. */
function dimsOf(n: Node): Dims | null {
  if (n.op === 'unit') return unitNamed(n.name)!.dims;
  if (n.op === '^') {
    const d = dimsOf(n.a);
    const k =
      n.b.op === 'num' ? n.b.value : n.b.op === 'neg' && n.b.a.op === 'num' ? -n.b.a.value : NaN;
    return d && Number.isFinite(k) ? powDims(d, k) : null;
  }
  if (n.op !== '*' && n.op !== '/') return null;
  const [a, b] = [dimsOf(n.a), dimsOf(n.b)];
  return a && b && mixDims(a, b, n.op === '*' ? 1 : -1);
}

/** Units written out, as `kg·m/s^2`. */
function unitText(n: Node): string {
  if (n.op === 'unit') return n.name;
  if (n.op === '^')
    return `${n.a.op === '*' || n.a.op === '/' ? `(${unitText(n.a)})` : unitText(n.a)}^${print(n.b)}`;
  if (n.op === '*') return `${unitText(n.a)}·${unitText(n.b)}`;
  if (n.op === '/')
    return `${unitText(n.a)}/${n.b.op === '*' || n.b.op === '/' ? `(${unitText(n.b)})` : unitText(n.b)}`;
  return print(n);
}

function binary(op: string, a: number, b: number): number {
  switch (op) {
    case '*':
      return a * b;
    case '/':
      return a / b;
    case '^':
      return a ** b;
    case '%':
      return a % b;
    case '<':
      return +(a < b);
    case '<=':
      return +(a <= b);
    case '>':
      return +(a > b);
    case '>=':
      return +(a >= b);
    case '==':
      return +(a === b);
    default:
      return +(a !== b);
  }
}

/** Parses and evaluates once, refusing results that aren't finite. */
export function calc(src: string, vars: Record<string, number> = {}, o: ExprOptions = {}): number {
  const x = parse(src, { variables: Object.keys(vars), ...o }).evaluate(vars);
  return Number.isFinite(x) ? x : refuse('That expression has no finite result.', o.field);
}

/** A function of one variable, for plotting and root finding. */
export function fnOf(src: string, name = 'x', o: ExprOptions = {}): (x: number) => number {
  const e = parse(src, { ...o, variables: [name] });
  const v = { [name]: 0 };
  return (x) => {
    v[name] = x;
    return e.evaluate(v);
  };
}

/** The value of a quantity in its own unit. */
export const inUnit = (q: Quantity) => q.value / (q.unit?.factor ?? 1);
export const unitOf = (q: Quantity) => q.unit?.name ?? siName(q.dims);
/** "12.5 km/h". */
export const showQuantity = (q: Quantity) => `${formatNumber(inUnit(q))} ${unitOf(q)}`.trim();

/** An expression written back as text. */
export function print(n: Node): string {
  switch (n.op) {
    case 'num':
      return String(n.value);
    case 'var':
    case 'unit':
      return n.name;
    case 'neg':
      return `-${print(n.a)}`;
    case 'not':
      return `not ${print(n.a)}`;
    case 'pct':
      return `${print(n.a)}%`;
    case 'if':
      return `if(${print(n.c)}, ${print(n.a)}, ${print(n.b)})`;
    case 'call':
      return `${n.name}(${n.args.map(print).join(', ')})`;
    default:
      return `(${print(n.a)} ${n.op} ${print(n.b)})`;
  }
}

/** Splits `left = right` or `left <= right` into its sides. */
export function relation(src: string, o: ExprOptions = {}) {
  const m = /(<=|>=|==|≤|≥|=|<|>)/.exec(src);
  if (!m) return refuse('Write a relation with =, <=, or >=.', o.field);
  const op = ({ '≤': '<=', '≥': '>=', '==': '=' } as Record<string, string>)[m[1]] ?? m[1];
  const shared = { ...o, budget: o.budget ?? budget() };
  return {
    op: op as '=' | '<' | '<=' | '>' | '>=',
    left: parse(src.slice(0, m.index), shared),
    right: parse(src.slice(m.index + m[1].length), shared),
  };
}

type Terms = { c: number; k: Map<string, number> };

/**
 * Coefficients of a linear expression, such as `3x + 2y - 4`. Refuses anything nonlinear.
 * Parts without variables may use any function.
 */
export function linear(
  e: Expr,
  field?: string,
): { constant: number; terms: Record<string, number> } {
  const no = (): never => refuse('Only linear expressions like 3x + 2y work here.', field);
  const value = parts.get(e) ?? ((n: Node) => parse(print(n), { field }).evaluate());
  const free = new Map<Node, boolean>();
  const varies = (n: Node): boolean => {
    let r = free.get(n);
    if (r === undefined) {
      r = n.op === 'var' || below(n).some(varies);
      free.set(n, r);
    }
    return r;
  };
  const scale = (t: Terms, s: number): Terms => ({
    c: t.c * s,
    k: new Map([...t.k].map(([v, x]) => [v, x * s])),
  });
  const add = (a: Terms, b: Terms): Terms => {
    const k = new Map(a.k);
    for (const [v, x] of b.k) k.set(v, (k.get(v) ?? 0) + x);
    return { c: a.c + b.c, k };
  };
  const fixed = (n: Node) => (varies(n) ? no() : value(n));
  const times = (a: Node, b: Node) =>
    varies(a) ? scale(walk(a), fixed(b)) : scale(walk(b), fixed(a));
  const walk = (n: Node): Terms => {
    if (!varies(n)) return { c: value(n), k: new Map() };
    switch (n.op) {
      case 'var':
        return { c: 0, k: new Map([[n.name, 1]]) };
      case 'neg':
        return scale(walk(n.a), -1);
      case 'pct':
        return scale(walk(n.a), 0.01);
      case '+':
      case '-': {
        const a = walk(n.a);
        const s = n.op === '+' ? 1 : -1;
        return add(a, n.b.op === 'pct' ? scale(a, s * fixed(n.b)) : scale(walk(n.b), s));
      }
      case '*':
        return times(n.a, n.b);
      case '/':
        return scale(walk(n.a), 1 / fixed(n.b));
      case '^':
        return fixed(n.b) === 1 ? walk(n.a) : no();
      case 'call':
        if (n.name === 'sum') return n.args.map(walk).reduce(add);
        if (n.name === 'avg' || n.name === 'mean')
          return scale(n.args.map(walk).reduce(add), 1 / n.args.length);
        if (n.name === 'pow' && fixed(n.args[1]) === 1) return walk(n.args[0]);
        return no();
      default:
        return no();
    }
  };
  const t = walk(e.ast);
  const terms: Record<string, number> = {};
  for (const v of e.variables) terms[v] = t.k.get(v) ?? 0;
  if (!Number.isFinite(t.c) || !Object.values(terms).every(Number.isFinite))
    refuse('That expression has no finite result.', field);
  return { constant: t.c + 0, terms };
}

export interface NoteLine {
  line: number;
  text: string;
  name?: string;
  result?: Quantity;
  error?: string;
}

/**
 * Evaluates a notepad line by line. `name = expr` assigns, `prev` is the last result,
 * `total` sums results since the last blank line, and `#` or `//` starts a comment.
 */
export function notepad(text: string, o: ExprOptions = {}): NoteLine[] {
  const vars: Record<string, Quantity> = {};
  const shared = { ...o, budget: o.budget ?? budget() };
  const out: NoteLine[] = [];
  let total: Quantity | undefined;
  const lines = text.split(/\r?\n/);
  if (lines.filter((l) => l.trim()).length > LIMITS.noteLines)
    refuse(`Keep the notes to ${LIMITS.noteLines} lines.`, o.field);
  lines.forEach((raw, i) => {
    const line = raw.replace(/(#|\/\/).*$/, '').trim();
    if (!line) {
      if (!raw.trim()) total = undefined;
      return;
    }
    const row: NoteLine = { line: i + 1, text: line };
    out.push(row);
    try {
      // Reading a line costs about as much as evaluating a long one.
      shared.budget.left -= 40 + line.length;
      if (shared.budget.left < 0) refuse('These notes take too much work. Shorten them.');
      const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*:?=(?!=)\s*(.*)$/.exec(line);
      if (m && (m[1] === '__proto__' || m[1] === 'constructor'))
        refuse(`"${m[1]}" can't be used as a name.`);
      const own = has(vars, 'total') ? vars.total : undefined;
      if (total) vars.total = total;
      let q: Quantity;
      let sums: boolean;
      try {
        const e = parse(m ? m[2] : line, { ...shared, variables: Object.keys(vars) });
        sums = e.variables.includes('total');
        q = e.quantity(vars);
      } finally {
        if (own) vars.total = own;
        else delete vars.total;
      }
      if (!Number.isFinite(q.value)) refuse('No finite result.');
      row.result = q;
      vars.prev = q;
      if (m) {
        row.name = m[1];
        vars[m[1]] = q;
      } else if (!total) total = q;
      else if (sameDims(total.dims, q.dims) && !sums)
        total = { ...total, value: total.value + q.value };
    } catch (err) {
      row.error = (err as Error).message;
    }
  });
  return out;
}
