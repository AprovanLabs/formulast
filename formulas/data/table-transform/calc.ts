// Compiles a parsed expression for evaluation over many rows, noting failed arithmetic
// anywhere along the way.
import { mean, median, round, stdev, sum } from 'formulast';
import { type Node, parse } from 'formulast/lib/expr';

type Fn = (v: number[]) => number;

export interface Compiled {
  /** Evaluates with variables by position. `state.bad` is set when any step failed. */
  run: Fn;
  state: { bad: boolean };
  cost: number;
}

const DIRECT = new Map<string, (...xs: number[]) => number>([
  ['abs', Math.abs],
  ['sign', Math.sign],
  ['sqrt', Math.sqrt],
  ['floor', Math.floor],
  ['ceil', Math.ceil],
  ['trunc', Math.trunc],
  ['round', (x, p = 0) => round(x, Math.max(-15, Math.min(15, Math.trunc(p))))],
  ['min', Math.min],
  ['max', Math.max],
  ['sum', (...xs) => sum(xs)],
  ['avg', (...xs) => mean(xs)],
  ['mean', (...xs) => mean(xs)],
  ['median', (...xs) => median(xs)],
  ['stdev', (...xs) => stdev(xs)],
  ['log', (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b))],
  ['cbrt', Math.cbrt],
  ['exp', Math.exp],
  ['ln', Math.log],
  ['log10', Math.log10],
  ['log2', Math.log2],
  ['hypot', Math.hypot],
  ['atan2', Math.atan2],
  ['sin', Math.sin],
  ['cos', Math.cos],
  ['tan', Math.tan],
  ['asin', Math.asin],
  ['acos', Math.acos],
  ['atan', Math.atan],
  ['sinh', Math.sinh],
  ['cosh', Math.cosh],
  ['tanh', Math.tanh],
  ['pow', Math.pow],
  ['mod', (a, b) => ((a % b) + b) % b],
  ['clamp', (x, lo, hi) => Math.min(hi, Math.max(lo, x))],
]);

/** Any other function, evaluated by the expression library itself. */
function borrowed(name: string, n: number): (...xs: number[]) => number {
  const names = Array.from({ length: n }, (_, i) => `p${i}`);
  const x = parse(`${name}(${names.join(',')})`, {
    variables: names,
    budget: { left: Number.POSITIVE_INFINITY },
  });
  const scope: Record<string, number> = {};
  return (...xs) => {
    for (let i = 0; i < n; i++) scope[names[i]] = xs[i];
    return x.evaluate(scope);
  };
}

export function compile(ast: Node): Compiled {
  const state = { bad: false };
  let cost = 0;
  const ok = (x: number) => {
    if (x - x !== 0) state.bad = true;
    return x;
  };
  const build = (n: Node): Fn => {
    cost++;
    switch (n.op) {
      case 'num': {
        const k = n.value;
        return Number.isFinite(k) ? () => k : () => ok(k);
      }
      case 'var': {
        const i = +n.name.slice(1);
        return (v) => v[i];
      }
      case 'neg': {
        const a = build(n.a);
        return (v) => -a(v);
      }
      case 'not': {
        const a = build(n.a);
        return (v) => (a(v) ? 0 : 1);
      }
      case 'pct': {
        const a = build(n.a);
        return (v) => a(v) / 100;
      }
      case 'if': {
        const c = build(n.c);
        const a = build(n.a);
        const b = build(n.b);
        return (v) => (c(v) ? a(v) : b(v));
      }
      case 'call': {
        const args = n.args.map(build);
        const direct = DIRECT.get(n.name);
        const fn = direct ?? borrowed(n.name, args.length);
        cost += (direct ? 1 : 12) + args.length;
        if (n.name === 'median') cost += 2 * args.length;
        if (n.name === 'fact') cost += 80;
        else if (n.name === 'gcd' || n.name === 'lcm') cost += 15;
        if (n.name === 'mod')
          return (v) => {
            const a = args[0](v);
            const b = args[1](v);
            if (b === 0) state.bad = true;
            return ok(((a % b) + b) % b);
          };
        if (args.length === 1) {
          const a = args[0];
          return (v) => ok(fn(a(v)));
        }
        if (args.length === 2) {
          const [a, b] = args;
          return (v) => ok(fn(a(v), b(v)));
        }
        return (v) => ok(fn(...args.map((a) => a(v))));
      }
      case 'unit':
      case 'to':
        return () => ok(Number.NaN);
    }
    const a = build(n.a);
    const b = build(n.b);
    switch (n.op) {
      case 'and':
        return (v) => (a(v) && b(v) ? 1 : 0);
      case 'or':
        return (v) => (a(v) || b(v) ? 1 : 0);
      case '+':
        if (n.b.op === 'pct')
          return (v) => {
            const x = a(v);
            return ok(x + b(v) * x);
          };
        return (v) => ok(a(v) + b(v));
      case '-':
        if (n.b.op === 'pct')
          return (v) => {
            const x = a(v);
            return ok(x - b(v) * x);
          };
        return (v) => ok(a(v) - b(v));
      case '*':
        return (v) => ok(a(v) * b(v));
      case '/':
        return (v) => {
          const x = a(v);
          const y = b(v);
          if (y === 0) state.bad = true;
          return ok(x / y);
        };
      case '%':
        return (v) => {
          const x = a(v);
          const y = b(v);
          if (y === 0) state.bad = true;
          return ok(x % y);
        };
      case '^':
        return (v) => ok(a(v) ** b(v));
      case '<':
        return (v) => +(a(v) < b(v));
      case '<=':
        return (v) => +(a(v) <= b(v));
      case '>':
        return (v) => +(a(v) > b(v));
      case '>=':
        return (v) => +(a(v) >= b(v));
      case '==':
        return (v) => +(a(v) === b(v));
      default:
        return (v) => +(a(v) !== b(v));
    }
  };
  const run = build(ast);
  return { run, state, cost };
}
