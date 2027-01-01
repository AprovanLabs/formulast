// Forward-mode automatic differentiation over a parsed expression.
import { gcd, lcm, refuse, round } from 'formulast';
import type { Node } from 'formulast/lib/expr';

/** A value and its partial derivatives, or null when it depends on no input. */
export interface Dual {
  v: number;
  g: number[] | null;
}
const k = (v: number): Dual => ({ v, g: null });
const one = (a: Dual, v: number, d: number): Dual => ({
  v,
  g: a.g ? a.g.map((x) => (x === 0 ? 0 : x * d)) : null,
});
const mix = (v: number, parts: [Dual, number][]): Dual => {
  let g: number[] | null = null;
  for (const [a, d] of parts) {
    if (!a.g) continue;
    g ??= new Array<number>(a.g.length).fill(0);
    for (let i = 0; i < g.length; i++) if (a.g[i] !== 0) g[i] += a.g[i] * d;
  }
  return { v, g };
};

const UNARY = new Map<string, (x: number) => [number, number]>([
  ['abs', (x) => [Math.abs(x), Math.sign(x)]],
  ['sqrt', (x) => [Math.sqrt(x), 0.5 / Math.sqrt(x)]],
  ['cbrt', (x) => [Math.cbrt(x), 1 / (3 * Math.cbrt(x) ** 2)]],
  ['exp', (x) => [Math.exp(x), Math.exp(x)]],
  ['ln', (x) => [Math.log(x), 1 / x]],
  ['log10', (x) => [Math.log10(x), 1 / (x * Math.LN10)]],
  ['log2', (x) => [Math.log2(x), 1 / (x * Math.LN2)]],
  ['log', (x) => [Math.log10(x), 1 / (x * Math.LN10)]],
  ['sin', (x) => [Math.sin(x), Math.cos(x)]],
  ['cos', (x) => [Math.cos(x), -Math.sin(x)]],
  ['tan', (x) => [Math.tan(x), 1 / Math.cos(x) ** 2]],
  ['asin', (x) => [Math.asin(x), 1 / Math.sqrt(1 - x * x)]],
  ['acos', (x) => [Math.acos(x), -1 / Math.sqrt(1 - x * x)]],
  ['atan', (x) => [Math.atan(x), 1 / (1 + x * x)]],
  ['sinh', (x) => [Math.sinh(x), Math.cosh(x)]],
  ['cosh', (x) => [Math.cosh(x), Math.sinh(x)]],
  ['tanh', (x) => [Math.tanh(x), 1 - Math.tanh(x) ** 2]],
  ['sign', (x) => [Math.sign(x), 0]],
  ['floor', (x) => [Math.floor(x), 0]],
  ['ceil', (x) => [Math.ceil(x), 0]],
  ['trunc', (x) => [Math.trunc(x), 0]],
  ['round', (x) => [round(x), 0]],
  [
    'fact',
    (x) => {
      let r = 1;
      for (let i = 2; i <= x && i <= 170; i++) r *= i;
      return [r, 0];
    },
  ],
]);
const FORWARD = new Set(['sin', 'cos', 'tan']);
const INVERSE = new Set(['asin', 'acos', 'atan']);
/** Functions that jump or bend, where a straight-line approximation can mislead. */
export const JUMPY = new Set([
  'sign',
  'floor',
  'ceil',
  'trunc',
  'round',
  'fact',
  'gcd',
  'lcm',
  'mod',
  'median',
  'min',
  'max',
  'clamp',
]);

function power(a: Dual, b: Dual): Dual {
  const v = a.v ** b.v;
  const da = b.v === 0 ? 0 : b.v * a.v ** (b.v - 1);
  // Below zero the slope in the exponent is undefined; the caller decides whether that matters.
  const db = a.v > 0 ? v * Math.log(a.v) : a.v < 0 ? NaN : 0;
  return mix(v, [
    [a, da],
    [b, db],
  ]);
}

const pick = (xs: Dual[], better: (a: number, b: number) => boolean) =>
  xs.reduce((m, x) => (better(x.v, m.v) ? x : m));

export function differentiate(root: Node, vars: Map<string, Dual>, degrees: boolean): Dual {
  const rad = degrees ? Math.PI / 180 : 1;
  const go = (n: Node): Dual => {
    switch (n.op) {
      case 'num':
        return k(n.value);
      case 'var':
        return vars.get(n.name)!;
      case 'neg': {
        const a = go(n.a);
        return one(a, -a.v, -1);
      }
      case 'pct': {
        const a = go(n.a);
        return one(a, a.v / 100, 0.01);
      }
      case 'not':
        return k(go(n.a).v ? 0 : 1);
      case 'and':
        return k(go(n.a).v && go(n.b).v ? 1 : 0);
      case 'or':
        return k(go(n.a).v || go(n.b).v ? 1 : 0);
      case 'if':
        return go(n.c).v ? go(n.a) : go(n.b);
      case 'call':
        return call(n.name, n.args.map(go));
      case 'unit':
      case 'to':
        return refuse('Units are not allowed here.', 'expression');
    }
    const a = go(n.a);
    const b = go(n.b);
    switch (n.op) {
      case '+':
      case '-': {
        const s = n.op === '+' ? 1 : -1;
        if (n.b.op === 'pct')
          return mix(a.v + s * b.v * a.v, [
            [a, 1 + s * b.v],
            [b, s * a.v],
          ]);
        return mix(a.v + s * b.v, [
          [a, 1],
          [b, s],
        ]);
      }
      case '*':
        return mix(a.v * b.v, [
          [a, b.v],
          [b, a.v],
        ]);
      case '/':
        return mix(a.v / b.v, [
          [a, 1 / b.v],
          [b, -a.v / (b.v * b.v)],
        ]);
      case '^':
        return power(a, b);
      case '%': {
        const v = a.v % b.v;
        return mix(v, [
          [a, 1],
          [b, -Math.round((a.v - v) / b.v)],
        ]);
      }
      case '<':
        return k(+(a.v < b.v));
      case '<=':
        return k(+(a.v <= b.v));
      case '>':
        return k(+(a.v > b.v));
      case '>=':
        return k(+(a.v >= b.v));
      case '==':
        return k(+(a.v === b.v));
      default:
        return k(+(a.v !== b.v));
    }
  };

  const call = (name: string, xs: Dual[]): Dual => {
    const [a, b, c] = xs;
    const u = UNARY.get(name);
    if (u && xs.length === 1) {
      if (FORWARD.has(name)) {
        const [v, d] = u(a.v * rad);
        return one(a, v, d * rad);
      }
      const [v, d] = u(a.v);
      return INVERSE.has(name) ? one(a, v / rad, d / rad) : one(a, v, d);
    }
    const total = () =>
      mix(
        xs.reduce((t, x) => t + x.v, 0),
        xs.map((x) => [x, 1]),
      );
    switch (name) {
      case 'round':
        return k(round(a.v, Math.max(-15, Math.min(15, Math.trunc(b.v)))));
      case 'log': {
        const la = Math.log(a.v);
        const lb = Math.log(b.v);
        return mix(la / lb, [
          [a, 1 / (a.v * lb)],
          [b, -la / (b.v * lb * lb)],
        ]);
      }
      case 'pow':
        return power(a, b);
      case 'atan2': {
        const r = a.v * a.v + b.v * b.v;
        return mix(Math.atan2(a.v, b.v) / rad, [
          [a, b.v / r / rad],
          [b, -a.v / r / rad],
        ]);
      }
      case 'min':
        return pick(xs, (x, y) => x < y);
      case 'max':
        return pick(xs, (x, y) => x > y);
      case 'sum':
        return total();
      case 'avg':
      case 'mean': {
        const t = total();
        return one(t, t.v / xs.length, 1 / xs.length);
      }
      case 'median': {
        const s = xs.slice().sort((p, q) => p.v - q.v);
        const m = s.length >> 1;
        if (s.length % 2) return s[m];
        return mix(s[m - 1].v + (s[m].v - s[m - 1].v) * 0.5, [
          [s[m - 1], 0.5],
          [s[m], 0.5],
        ]);
      }
      case 'stdev': {
        const m = xs.reduce((t, x) => t + x.v, 0) / xs.length;
        const v = Math.sqrt(xs.reduce((t, x) => t + (x.v - m) ** 2, 0) / (xs.length - 1));
        return mix(
          v,
          xs.map((x) => [x, v === 0 ? 0 : (x.v - m) / ((xs.length - 1) * v)]),
        );
      }
      case 'hypot': {
        const v = Math.hypot(...xs.map((x) => x.v));
        return mix(
          v,
          xs.map((x) => [x, v === 0 ? 0 : x.v / v]),
        );
      }
      case 'mod': {
        const v = ((a.v % b.v) + b.v) % b.v;
        return mix(v, [
          [a, 1],
          [b, -Math.round((a.v - v) / b.v)],
        ]);
      }
      case 'clamp':
        return Math.max(b.v, a.v) > c.v ? c : a.v < b.v ? b : a;
      case 'gcd':
        return k(gcd(a.v, b.v));
      case 'lcm':
        return k(lcm(a.v, b.v));
    }
    return refuse(`"${name}" is not supported here.`, 'expression');
  };
  return go(root);
}
