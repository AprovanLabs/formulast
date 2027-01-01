import { budget, type Node, parse } from 'formulast/lib/expr';
import { type Curve, kids } from '../_shared/w2-expressions-numerics';

function text(n: Node): string {
  switch (n.op) {
    case 'num':
      return Number.isFinite(n.value) ? `(${n.value})` : '(1e999)';
    case 'var':
    case 'unit':
      return n.name;
    case 'neg':
      return `(-${text(n.a)})`;
    case 'not':
      return `(not ${text(n.a)})`;
    case 'pct':
      return `(${text(n.a)})%`;
    case 'if':
      return `if(${text(n.c)}, ${text(n.a)}, ${text(n.b)})`;
    case 'call':
      return `${n.name}(${n.args.map(text).join(', ')})`;
    default:
      return `(${text(n.a)} ${n.op} ${text(n.b)})`;
  }
}

const size = (v: number) => (Number.isFinite(v) ? Math.abs(v) : 0);

/**
 * Estimates how large the terms are that cancel inside a curve at a given x, so that
 * rounding dust can be told from genuinely small values.
 */
export function termsOf(c: Curve, degrees: boolean): (x: number) => number {
  const vars: Record<string, number> = Object.fromEntries(c.params);
  const variables = [...c.params.keys(), c.name];
  const work = budget(6000);
  const compiled = new Map<Node, (v: Record<string, number>) => number>();
  const value = (n: Node): number => {
    if (n.op === 'num') return n.value;
    if (n.op === 'var') return vars[n.name];
    let f = compiled.get(n);
    if (!f) {
      const e = parse(text(n), { variables, degrees, budget: work });
      f = (v) => e.evaluate(v);
      compiled.set(n, f);
    }
    return f(vars);
  };
  // [value, size of the terms behind it]
  const go = (n: Node): [number, number] => {
    switch (n.op) {
      case 'num':
      case 'var': {
        const v = value(n);
        return [v, size(v)];
      }
      case 'neg': {
        const [v, m] = go(n.a);
        return [-v, m];
      }
      case 'pct': {
        const [v, m] = go(n.a);
        return [v / 100, m / 100];
      }
      case '+':
      case '-': {
        const [a, ma] = go(n.a);
        const [b, mb] = go(n.b);
        const k = n.b.op === 'pct' ? a : 1;
        const v = n.op === '+' ? a + b * k : a - b * k;
        return [v, Math.max(ma, mb * Math.abs(k), size(v))];
      }
      case '*': {
        const [a, ma] = go(n.a);
        const [b, mb] = go(n.b);
        return [a * b, Math.max(ma * size(b), mb * size(a), size(a * b))];
      }
      case '/': {
        const [a, ma] = go(n.a);
        const [b] = go(n.b);
        return [a / b, b ? size(ma / b) : 0];
      }
      case '^': {
        const [a, ma] = go(n.a);
        const [p] = go(n.b);
        const v = a ** p;
        return [v, Math.max(size(v), p > 0 ? size(ma ** p) : 0)];
      }
      case 'if':
        return go(value(n.c) ? n.a : n.b);
      case 'call': {
        const args = kids(n).map(go);
        const v = value(n);
        const top = Math.max(0, ...args.map((q) => q[1]));
        switch (n.name) {
          case 'sin':
          case 'cos':
          case 'tan':
            return [v, Math.max(1, size(v))];
          case 'ln':
          case 'log':
          case 'log10':
          case 'log2':
            return [v, Math.max(1, size(v))];
          case 'abs':
          case 'sum':
          case 'avg':
          case 'mean':
          case 'min':
          case 'max':
          case 'clamp':
          case 'hypot':
            return [v, Math.max(top, size(v))];
          case 'pow':
            return [v, Math.max(size(v), args[1][0] > 0 ? size(args[0][1] ** args[1][0]) : 0)];
          case 'sqrt':
            return [v, Math.sqrt(top)];
          case 'cbrt':
            return [v, Math.cbrt(top)];
          default:
            return [v, size(v)];
        }
      }
      default: {
        const v = value(n);
        return [v, size(v)];
      }
    }
  };
  let left = 8000;
  return (x) => {
    vars[c.name] = x;
    left -= c.cost + 3;
    // Out of allowance: callers fall back to the scale of the whole curve.
    if (left < 0) return Infinity;
    try {
      return size(go(c.ast)[1]);
    } catch {
      return Infinity;
    }
  };
}
