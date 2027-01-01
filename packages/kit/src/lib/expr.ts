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
  sameDims,
  siName,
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
  /** Trigonometry in degrees. */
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
const fact = (n: number) => {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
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

/** How deep a tree goes. */
function height(n: Node): number {
  const below: Node[] =
    n.op === 'call'
      ? n.args
      : n.op === 'if'
        ? [n.c, n.a, n.b]
        : 'b' in n
          ? [n.a, n.b]
          : 'a' in n
            ? [n.a]
            : [];
  let h = 0;
  for (const c of below) h = Math.max(h, height(c));
  return h + 1;
}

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
  // "5 km in miles" converts; "20 in" is inches.
  const converts = () => {
    const n = peek(1);
    return n.t === 'id' && n.v !== 'to' && n.v !== 'in' && n.v !== 'per' && !!unitNode(n.v);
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
        a = { op: 'to', a, b: product() };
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
    if (!declared(n) && has(CONSTS, n)) return { op: 'num', value: CONSTS[n] };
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
        // "10 % 3" is a remainder; "10% + 5" and "10% of 50" are percentages.
        if (
          n.t === 'num' ||
          is('(') ||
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
    return eat('^') ? { op: '^', a, b: deeper(unary) } : a;
  };
  const unary = (): Node => {
    if (eat('-')) return { op: 'neg', a: deeper(unary) };
    if (eat('+')) return deeper(unary);
    return power();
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
        // "5 ft 3 in"
        const b = power();
        const c = startsValue() ? { op: '*' as const, a: b, b: power() } : b;
        a = { op: '+', a, b: c };
      } else return a;
    }
  };
  const sumOf = level(['+', '-'], product);
  const compare = level(['<', '<=', '>', '>=', '==', '!='], sumOf, true);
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
  const spend = () => {
    if (--work.left < 0)
      fail('This expression takes too much work. Simplify it or use fewer samples.');
  };
  const rad = o.degrees ? Math.PI / 180 : 1;
  const apply = (n: string, xs: number[]) => {
    const fn = func(n)!;
    if (rad !== 1 && !(o.functions && has(o.functions, n))) {
      if (n === 'sin' || n === 'cos' || n === 'tan') return fn.fn(xs[0] * rad);
      if (n === 'asin' || n === 'acos' || n === 'atan' || n === 'atan2') return fn.fn(...xs) / rad;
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

  const qty = (n: Node, v: Record<string, number | Quantity>): Quantity => {
    spend();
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
        if (args.every(isPlain))
          return plain(
            apply(
              n.name,
              args.map((x) => x.value),
            ),
          );
        if (n.name === 'sqrt' || n.name === 'cbrt')
          return si(apply(n.name, [a.value]), powDims(a.dims, n.name === 'sqrt' ? 0.5 : 1 / 3));
        if (n.name === 'sign') return plain(Math.sign(a.value));
        if (n.name === 'pow') return raise(a, bare(args[1], 'An exponent'));
        if (n.name === 'atan2') {
          match(a, args[1], 'compare');
          return plain(apply(n.name, [a.value, args[1].value]));
        }
        if (!SAME.has(n.name) || (o.functions && has(o.functions, n.name)))
          return fail(`${n.name} needs plain numbers.`);
        if (n.name === 'round' || n.name === 'floor' || n.name === 'ceil' || n.name === 'trunc') {
          const k = a.unit?.factor ?? 1;
          const rest = args.slice(1).map((x) => bare(x, n.name));
          return { ...a, value: apply(n.name, [a.value / k, ...rest]) * k };
        }
        for (const x of args) match(a, x, 'combine');
        return {
          ...a,
          value: apply(
            n.name,
            args.map((x) => x.value),
          ),
        };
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
        return { ...a, value: a.value + k * b.value };
      }
      case '*': {
        if (isPlain(a) && b.unit) return { ...b, value: a.value * b.value };
        if (isPlain(b) && a.unit) return { ...a, value: a.value * b.value };
        const r = si(a.value * b.value, mixDims(a.dims, b.dims));
        return n.a.op === 'unit' && n.b.op === 'unit'
          ? { ...r, unit: { factor: r.value, dims: r.dims, name: `${n.a.name}·${n.b.name}` } }
          : r;
      }
      case '/': {
        if (isPlain(b)) return { ...a, value: a.value / b.value };
        const r = si(a.value / b.value, mixDims(a.dims, b.dims, -1));
        if (isPlain(r) || !b.unit || b.value !== b.unit.factor) return r;
        if (a.unit) {
          const under = /[·/]/.test(b.unit.name) ? `(${b.unit.name})` : b.unit.name;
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
        const r = raise(a, k);
        return n.a.op === 'unit' && Number.isInteger(k)
          ? { ...r, unit: { factor: r.value, dims: r.dims, name: `${n.a.name}^${k}` } }
          : r;
      }
      case 'to': {
        match(a, b, 'convert between');
        const u = b.unit ?? { factor: b.value, dims: b.dims, name: print(n.b) };
        if (!(u.factor > 0)) fail('Convert to a unit.');
        const shift = (a.unit?.offset ?? 0) - (u.offset ?? 0);
        return { value: a.value + shift, dims: b.dims, unit: u };
      }
      case '%':
        match(a, b, 'combine');
        return { ...a, value: a.value % b.value };
      default:
        match(a, b, 'compare');
        return plain(binary(n.op, a.value, b.value));
    }
  };
  const raise = (a: Quantity, k: number) =>
    isPlain(a) ? plain(a.value ** k) : si(a.value ** k, powDims(a.dims, k));

  return {
    ast,
    variables: vars,
    evaluate: (v = {}) => (o.units ? qty(ast, v).value : num(ast, v)),
    quantity: (v = {}) => qty(ast, v),
  };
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

/**
 * Coefficients of a linear expression, such as `3x + 2y - 4`. Refuses anything nonlinear.
 */
export function linear(
  e: Expr,
  field?: string,
): { constant: number; terms: Record<string, number> } {
  const at = (k: Record<string, number>) =>
    e.evaluate(Object.fromEntries(e.variables.map((v) => [v, k[v] ?? 0])));
  const constant = at({});
  const terms: Record<string, number> = {};
  for (const v of e.variables) terms[v] = at({ [v]: 1 }) - constant;
  for (const s of [2.5, -1.75]) {
    const probe = Object.fromEntries(e.variables.map((v, i) => [v, s + i * 0.37]));
    const want = e.variables.reduce((t, v) => t + terms[v] * probe[v], constant);
    if (!(Math.abs(at(probe) - want) <= 1e-8 * Math.max(1, Math.abs(want))))
      refuse('Only linear expressions like 3x + 2y work here.', field);
  }
  return { constant, terms };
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
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/(#|\/\/).*$/, '').trim();
    if (!line) {
      if (!raw.trim()) total = undefined;
      return;
    }
    const row: NoteLine = { line: i + 1, text: line };
    out.push(row);
    try {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*:?=(?!=)\s*(.*)$/.exec(line);
      if (m && (m[1] === '__proto__' || m[1] === 'constructor'))
        refuse(`"${m[1]}" can't be used as a name.`);
      const scope = { ...vars };
      if (total) scope.total = total;
      const e = parse(m ? m[2] : line, { ...shared, variables: Object.keys(scope) });
      const q = e.quantity(scope);
      if (!Number.isFinite(q.value)) refuse('No finite result.');
      row.result = q;
      vars.prev = q;
      if (m) {
        row.name = m[1];
        vars[m[1]] = q;
      } else if (!total) total = q;
      else if (sameDims(total.dims, q.dims) && !e.variables.includes('total'))
        total = { ...total, value: total.value + q.value };
    } catch (err) {
      row.error = (err as Error).message;
    }
  });
  return out;
}
