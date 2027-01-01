// Numerical work on one-variable expressions: sampling, roots, extrema, and breaks.
import { check, f, Refused, refuse } from 'formulast';
import { budget, calc, FUNCTIONS, type Node, parse } from 'formulast/lib/expr';

export type Fn = (x: number) => number;

export const LIMIT = 1e12;
export const bound = (label: string, help?: string) =>
  f.number({ label, min: -LIMIT, max: LIMIT, help });

export const angleInput = () =>
  f.choice({
    label: 'Angles',
    options: { radians: 'Radians', degrees: 'Degrees' },
    default: 'radians',
    advanced: true,
  });

export const paramsInput = () =>
  f.optional(
    f.text({
      label: 'Constants',
      maxLength: 300,
      advanced: true,
      help: 'Fixed values for other names, such as a = 2; k = 0.5.',
    }),
  );

/** A readable number with up to `digits` significant digits. */
export function num(x: number, digits = 10): string {
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e15 || a < 1e-6)
    return x
      .toExponential(digits - 1)
      .replace(/\.?0+e/, 'e')
      .replace('e+', 'e');
  return String(Number(x.toPrecision(digits)));
}

export const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** What one call takes from the meter. */
export const price = (c: { cost: number }) => c.cost + 3;

/** Drops rounding dust near zero. */
export const dust = (x: number, scale: number) => (Math.abs(x) <= 1e-13 * Math.abs(scale) ? 0 : x);

export function checkRange(lo: number, hi: number, field: string) {
  check(hi > lo, 'The end of the range must be above its start.', field);
  check(
    hi - lo >= 1e-9 && hi - lo > 1e-9 * Math.max(Math.abs(lo), Math.abs(hi)),
    'That range is too narrow. Widen it.',
    field,
  );
}

const BANNED = ['__proto__', 'constructor', 'prototype', 'and', 'or', 'not', 'if', 'of'];
const goodName = (n: string) => /^[A-Za-z_]\w{0,19}$/.test(n) && !BANNED.includes(n);

/** Splits at semicolons, line breaks, and commas outside brackets. */
function assignments(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth) depth--;
    else if (c === undefined || c === ';' || c === '\n' || c === '\r' || (c === ',' && !depth)) {
      out.push(text.slice(start, i));
      start = i + 1;
      depth = 0;
    }
  }
  return out;
}

export function readParams(
  text: string | null,
  degrees: boolean,
  field = 'constants',
): Map<string, number> {
  const out = new Map<string, number>();
  if (!text?.trim()) return out;
  for (const part of assignments(text)) {
    if (!part.trim()) continue;
    const m = /^\s*([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(part);
    if (!m) return refuse('Write constants like a = 2; k = 0.5.', field);
    const name = m[1];
    check(goodName(name), `"${clip(name, 20)}" can't be used as a name.`, field);
    check(!out.has(name), `${name} is given twice.`, field);
    check(out.size < 12, 'Give at most 12 constants.', field);
    out.set(name, calc(m[2], Object.fromEntries(out), { field, degrees }));
  }
  return out;
}

export const kids = (n: Node): Node[] =>
  n.op === 'call'
    ? n.args
    : n.op === 'if'
      ? [n.c, n.a, n.b]
      : 'b' in n
        ? [n.a, n.b]
        : 'a' in n
          ? [n.a]
          : [];

/** Rough cost of one evaluation, in evaluation steps. */
export function costOf(n: Node): number {
  let c = 1;
  if (n.op === 'call') {
    if (n.name === 'fact') c += 60;
    else if (n.name === 'gcd' || n.name === 'lcm') c += 10;
    else if (n.name === 'median' || n.name === 'stdev') c += n.args.length;
    else c += 1;
  }
  for (const k of kids(n)) c += costOf(k);
  return c;
}

/** A shared allowance of work. Once spent, functions return NaN. */
export class Meter {
  left: number;
  calls = 0;
  engine = budget();
  constructor(steps = 40000) {
    this.left = steps;
  }
  get spent() {
    return this.left <= 0;
  }
}

export interface Curve {
  fn: Fn;
  ast: Node;
  cost: number;
  name: string;
  text: string;
  params: Map<string, number>;
}

/** Splits off a leading `y =` or `f(x) =`. */
export function stripLead(src: string): { body: string; name?: string } {
  const t = src.trim();
  const g = /^[A-Za-z]\w*\s*\(\s*([A-Za-z_]\w*)\s*\)\s*=(?!=)(.*)$/s.exec(t);
  if (g && !FUNCTIONS.includes(t.slice(0, t.indexOf('(')).trim()))
    return { body: g[2].trim(), name: g[1] };
  const y = /^y\s*=(?!=)(.*)$/s.exec(t);
  return y ? { body: y[1].trim() } : { body: t };
}

/** The one unknown among several expressions. */
export function unknownOf(
  bodies: string[],
  params: Map<string, number>,
  field: string,
  given?: string,
): string {
  if (given !== undefined) {
    check(goodName(given), `"${clip(given, 20)}" can't be the variable.`, field);
    check(!params.has(given), `${given} is both the variable and a constant.`, field);
    return given;
  }
  const free: string[] = [];
  for (const b of bodies)
    for (const v of parse(b, { field }).variables)
      if (!params.has(v) && !free.includes(v)) free.push(v);
  if (free.length > 1) {
    const fn = free.find((v) => FUNCTIONS.includes(v));
    if (fn) refuse(`Write ${fn}(…) with parentheses.`, field);
    refuse(
      `Only one variable can vary, but ${free
        .slice(0, 4)
        .map((v) => clip(v, 20))
        .join(', ')} are unknown. Give the others values under Constants.`,
      field,
    );
  }
  return free[0] ?? (params.has('x') ? 't' : 'x');
}

export function curve(
  body: string,
  name: string,
  params: Map<string, number>,
  meter: Meter,
  field: string,
  degrees = false,
): Curve {
  const vars: Record<string, number> = Object.fromEntries(params);
  const e = parse(body, {
    field,
    variables: [...params.keys(), name],
    degrees,
    budget: meter.engine,
  });
  const cost = costOf(e.ast);
  check(cost <= 300, 'That expression is too long. Simplify it.', field);
  const fn: Fn = (x) => {
    if (meter.left < cost + 3) {
      meter.left = 0;
      return NaN;
    }
    // A flat charge covers the bookkeeping around each call.
    meter.left -= cost + 3;
    meter.calls++;
    vars[name] = x;
    return e.evaluate(vars);
  };
  return { fn, ast: e.ast, cost, name, text: body, params };
}

/** Reads one expression such as `sin(t)` or `f(t) = sin(t)`. */
export function oneCurve(
  src: string,
  constants: string | null,
  meter: Meter,
  field: string,
  degrees = false,
): Curve {
  const params = readParams(constants, degrees);
  const { body, name } = stripLead(src);
  check(body, 'Enter an expression, such as x^2 - 2.', field);
  return curve(body, unknownOf([body], params, field, name), params, meter, field, degrees);
}

export function rethrow(err: unknown, prefix: string, field: string): never {
  if (err instanceof Refused) refuse(`${prefix}${err.message}`, field);
  throw err;
}

export const grid = (lo: number, hi: number, n: number) => {
  const xs: number[] = [];
  for (let i = 0; i < n; i++) xs.push(lo + ((hi - lo) * i) / n);
  xs.push(hi);
  return xs;
};

// ---------------------------------------------------------------- Brent

export interface Bracket {
  x: number;
  fx: number;
  /** The other end of the final bracket. */
  other: number;
  fo: number;
  steps: number;
  done: boolean;
}

/** Brent's method on a bracket whose ends differ in sign. */
export function brent(
  fn: Fn,
  a: number,
  fa: number,
  b: number,
  fb: number,
  tol: number,
  most = 120,
): Bracket {
  let c = a;
  let fc = fa;
  let d = b - a;
  let e = d;
  let steps = 0;
  let done = false;
  for (; steps < most; steps++) {
    if (fb > 0 === fc > 0) {
      c = a;
      fc = fa;
      d = e = b - a;
    }
    if (Math.abs(fc) < Math.abs(fb)) {
      a = b;
      b = c;
      c = a;
      fa = fb;
      fb = fc;
      fc = fa;
    }
    const t = 2 * Number.EPSILON * Math.abs(b) + tol / 2;
    const m = (c - b) / 2;
    if (fb === 0 || Math.abs(m) <= t) {
      done = true;
      break;
    }
    if (Math.abs(e) >= t && Math.abs(fa) > Math.abs(fb)) {
      const s = fb / fa;
      let p: number;
      let q: number;
      if (a === c) {
        p = 2 * m * s;
        q = 1 - s;
      } else {
        const r = fb / fc;
        q = fa / fc;
        p = s * (2 * m * q * (q - r) - (b - a) * (r - 1));
        q = (q - 1) * (r - 1) * (s - 1);
      }
      if (p > 0) q = -q;
      else p = -p;
      if (2 * p < Math.min(3 * m * q - Math.abs(t * q), Math.abs(e * q))) {
        e = d;
        d = p / q;
      } else d = e = m;
    } else d = e = m;
    a = b;
    fa = fb;
    b += Math.abs(d) > t ? d : m > 0 ? t : -t;
    fb = fn(b);
    if (!Number.isFinite(fb)) break;
  }
  return { x: b, fx: fb, other: c, fo: fc, steps, done };
}

/** Brent's method for the minimum of `fn` on [a, b]. */
export function minimize(fn: Fn, a: number, b: number, tol: number, most = 80) {
  const G = 0.3819660112501051;
  let x = a + G * (b - a);
  let w = x;
  let v = x;
  let fx = fn(x);
  let fw = fx;
  let fv = fx;
  let d = 0;
  let e = 0;
  let steps = 0;
  for (; steps < most; steps++) {
    const m = (a + b) / 2;
    const t1 = Math.sqrt(Number.EPSILON) * Math.abs(x) + tol / 3;
    const t2 = 2 * t1;
    if (Math.abs(x - m) <= t2 - (b - a) / 2) break;
    let golden = true;
    if (Math.abs(e) > t1) {
      const r = (x - w) * (fx - fv);
      let q = (x - v) * (fx - fw);
      let p = (x - v) * q - (x - w) * r;
      q = 2 * (q - r);
      if (q > 0) p = -p;
      else q = -q;
      const last = e;
      e = d;
      if (Math.abs(p) < Math.abs((q * last) / 2) && p > q * (a - x) && p < q * (b - x)) {
        d = p / q;
        const u = x + d;
        if (u - a < t2 || b - u < t2) d = x < m ? t1 : -t1;
        golden = false;
      }
    }
    if (golden) {
      e = (x < m ? b : a) - x;
      d = G * e;
    }
    const u = x + (Math.abs(d) >= t1 ? d : d > 0 ? t1 : -t1);
    const fu = fn(u);
    if (Number.isNaN(fu)) break;
    if (fu <= fx) {
      if (u < x) b = x;
      else a = x;
      v = w;
      fv = fw;
      w = x;
      fw = fx;
      x = u;
      fx = fu;
    } else {
      if (u < x) a = u;
      else b = u;
      if (fu <= fw || w === x) {
        v = w;
        fv = fw;
        w = u;
        fw = fu;
      } else if (fu <= fv || v === x || v === w) {
        v = u;
        fv = fu;
      }
    }
  }
  return { x, fx, steps };
}

// ---------------------------------------------------------------- Breaks

export type BreakKind = 'pole' | 'jump';

/**
 * Judges a narrowed sign change. Near a root the values shrink toward it; near a pole
 * they grow; across a jump they stay apart.
 */
export function judge(fn: Fn, r: Bracket, fa: number, fb: number, h: number): 'root' | BreakKind {
  if (r.fx === 0) return 'root';
  if (!Number.isFinite(r.fx)) return 'jump';
  const [xl, fl, xr, fr] = r.x < r.other ? [r.x, r.fx, r.other, r.fo] : [r.other, r.fo, r.x, r.fx];
  const gap = Math.abs(fr - fl);
  const start = Math.abs(fb - fa);
  const width = Math.max(xr - xl, 4 * Number.EPSILON * Math.abs(xl));
  // A smooth curve changes across the final sliver in proportion to its width.
  if (gap <= (start * 200 * width) / h || gap <= 1e-11 * start) return 'root';
  const d = Math.max(h * 1e-3, 1e4 * width);
  const far = Math.min(d * 30, h / 2);
  const [l1, r1, l2, r2] = [fn(xl - d), fn(xr + d), fn(xl - far), fn(xr + far)];
  if (![l1, r1, l2, r2].every(Number.isFinite)) return 'jump';
  const near = Math.abs(r1 - l1);
  const wide = Math.abs(r2 - l2);
  if (near > wide * 1.5) return 'pole';
  if (gap <= 0.2 * wide && wide > near * 1.2) return 'root';
  // Rounding noise in a nearly flat difference.
  if (gap <= 1e-9 * start) return 'root';
  return gap > start * 1.5 ? 'pole' : 'jump';
}

/** Finds where a curve stops being defined between a defined `good` and an undefined `bad`. */
export function edge(fn: Fn, good: number, bad: number, steps = 50): [number, number] {
  let v = fn(good);
  for (let i = 0; i < steps; i++) {
    const m = (good + bad) / 2;
    if (m === good || m === bad) break;
    const fm = fn(m);
    if (Number.isFinite(fm)) {
      good = m;
      v = fm;
    } else bad = m;
  }
  return [good, v];
}

/**
 * Looks for a break inside [a, b] by chasing the steepest half. Returns null when the
 * curve is continuous there.
 */
export function chase(
  fn: Fn,
  a: number,
  fa: number,
  b: number,
  fb: number,
  scale: number,
): { x: number; kind: BreakKind; left: number; right: number } | null {
  const start = Math.abs(fb - fa);
  const h = b - a;
  for (let i = 0; i < 44; i++) {
    const m = (a + b) / 2;
    if (m === a || m === b) break;
    const fm = fn(m);
    if (!Number.isFinite(fm))
      return { x: m, kind: Number.isNaN(fm) ? 'jump' : 'pole', left: a, right: b };
    if (Math.abs(fm - fa) >= Math.abs(fb - fm)) {
      b = m;
      fb = fm;
    } else {
      a = m;
      fa = fm;
    }
    if (i === 12 && Math.abs(fb - fa) < start / 200) return null;
  }
  const gap = Math.abs(fb - fa);
  if (gap <= 1e-3 * start || gap <= 1e-9 * scale) return null;
  const x = (a + b) / 2;
  const d = h * 1e-3;
  const [l1, r1, l2, r2] = [fn(x - d), fn(x + d), fn(x - 20 * d), fn(x + 20 * d)];
  const grows = (n: number, w: number) => Math.abs(n) > 3 * Math.abs(w);
  const pole = gap > 4 * start || grows(l1, l2) || grows(r1, r2);
  return { x, kind: pole ? 'pole' : 'jump', left: a, right: b };
}

// ---------------------------------------------------------------- Roots

export interface Root {
  x: number;
  /** Value of the function at x. */
  fx: number;
  kind: 'crossing' | 'touching' | 'endpoint';
  method: string;
  steps: number;
  /** False when refinement stopped early. */
  done: boolean;
}

export interface Scan {
  roots: Root[];
  breaks: { x: number; kind: BreakKind }[];
  /** True when the curve sits on zero over a stretch. */
  flat: boolean;
  /** True when the search stopped at a limit. */
  cut: boolean;
}

const opposite = (a: number, b: number) => (a < 0 && b > 0) || (a > 0 && b < 0);

/** Typical size of the values, ignoring infinities. */
export function scaleOf(ys: number[]): number {
  const s = ys.filter(Number.isFinite).map(Math.abs);
  if (!s.length) return 0;
  s.sort((p, q) => p - q);
  return s[Math.floor(0.9 * (s.length - 1))] || s[s.length - 1];
}

/** Snaps a root to a nearby round number when that is at least as good. */
export function tidy(fn: Fn, x: number, fx: number, span: number, soft = false): [number, number] {
  if (x === 0) return [0, fx];
  const tries = Math.abs(x) < 1e-9 * span ? [0] : [];
  for (const d of soft ? [6, 8, 10] : [10, 12, 14]) tries.push(Number(x.toPrecision(d)));
  for (const c of tries) {
    if (c === x) break;
    const v = fn(c);
    if (soft ? v === 0 || Math.abs(v) < Math.abs(fx) : Math.abs(v) <= Math.abs(fx)) return [c, v];
  }
  return [x, fx];
}

/**
 * Sharpens the position of a touching root. The bottom of a smooth valley is flat in
 * floating point, so take the middle of two points at equal height.
 */
function center(g: Fn, x: number, fx: number, h: number, rise: number): [number, number] {
  if (!(rise > 0)) return [x, fx];
  const middle = (up: number, reach: number) => {
    const target = fx + up;
    const side = (dir: number) => {
      const out = x + dir * reach;
      const fo = g(out);
      if (!(fo > target)) return NaN;
      const r = brent((t) => g(t) - target, x, -up, out, fo - target, h * 1e-12, 60);
      return r.done ? r.x : NaN;
    };
    const l = side(-1);
    const r = l < x ? side(1) : NaN;
    return l < r ? { m: (l + r) / 2, w: r - l } : null;
  };
  const one = middle(rise, h / 4);
  if (!one) return [x, fx];
  let m = one.m;
  // On a lopsided valley the midpoint drifts in proportion to the height; extrapolate it away.
  const two = middle(rise * 2, one.w * 1.5 + Math.abs(one.m - x));
  if (two) {
    const ratio = two.w / one.w;
    if (Math.abs(ratio - Math.SQRT2) < 0.05) m = 2 * one.m - two.m;
  }
  const fm = g(m);
  return fm <= fx + rise * 1e-4 ? [m, fm] : [x, fx];
}

/** Sharpens a V-shaped minimum by meeting the lines through its two sides. */
function corner(g: Fn, x: number, fx: number, h: number): [number, number] {
  let d = h / 4;
  for (let k = 0; k < 6; k++) {
    const [l2, l1, r1, r2] = [g(x - 2 * d), g(x - d), g(x + d), g(x + 2 * d)];
    const sl = (l1 - l2) / d;
    const sr = (r2 - r1) / d;
    if (!(sl < 0 && sr > 0)) break;
    const c = x + (r1 - l1 - d * (sl + sr)) / (sl - sr);
    if (!(Math.abs(c - x) <= d)) break;
    const fc = g(c);
    if (fc < fx) [x, fx] = [c, fc];
    if (fx <= 0) break;
    d /= 16;
  }
  return [x, fx];
}

export interface ScanOptions {
  /** Most roots to collect. */
  most?: number;
  /** Relative accuracy in x. */
  tol?: number;
  /** Size of the terms being subtracted, to judge rounding noise. */
  noise?: (x: number) => number;
  /** Judge touching roots against nearby values only, for curves that span many decades. */
  local?: boolean;
  /** Look for touching roots and hidden pairs. */
  touch?: boolean;
  /** Look for roots on the edge of the domain. */
  edges?: boolean;
  /** Keep this much work in reserve. */
  reserve?: number;
  meter?: Meter;
}

/** Every root of `fn` that a scan over the samples can see. */
export function findRoots(fn: Fn, xs: number[], ys: number[], o: ScanOptions = {}): Scan {
  const n = xs.length - 1;
  const span = xs[n] - xs[0];
  const most = o.most ?? 40;
  const tol = (o.tol ?? 1e-15) * span;
  const scale = scaleOf(ys);
  const out: Scan = { roots: [], breaks: [], flat: false, cut: false };
  const low = () => !!o.meter && o.meter.left <= (o.reserve ?? 0);
  const noiseAt = (x: number) => (o.noise ? 64 * Number.EPSILON * Math.abs(o.noise(x)) : 0);

  const add = (r: Root) => {
    [r.x, r.fx] = tidy(fn, r.x, r.fx, span, r.kind === 'touching');
    if (r.x < xs[0]) r.x = xs[0];
    if (r.x > xs[n]) r.x = xs[n];
    out.roots.push(r);
  };
  const cross = (a: number, fa: number, b: number, fb: number, h: number) => {
    const r = brent(fn, a, fa, b, fb, tol);
    if (o.meter?.spent) {
      out.cut = true;
      return;
    }
    const kind = judge(fn, r, fa, fb, h);
    if (kind === 'root')
      add({
        x: r.x,
        fx: r.fx,
        kind: 'crossing',
        method: "Brent's method",
        steps: r.steps,
        done: r.done,
      });
    else out.breaks.push({ x: dust(r.x, span * 100), kind });
  };

  // Samples sitting exactly on zero.
  for (let i = 0; i <= n; i++) {
    if (ys[i] !== 0) continue;
    let j = i;
    while (j < n && ys[j + 1] === 0) j++;
    if (j > i) {
      out.flat = true;
      i = j;
      continue;
    }
    if (out.roots.length >= most) {
      out.cut = true;
      break;
    }
    const l = i > 0 ? ys[i - 1] : NaN;
    const r = i < n ? ys[i + 1] : NaN;
    const kind =
      !Number.isFinite(l) || !Number.isFinite(r)
        ? 'endpoint'
        : opposite(l, r)
          ? 'crossing'
          : 'touching';
    out.roots.push({ x: xs[i], fx: 0, kind, method: 'Exact sample', steps: 0, done: true });
  }

  for (let i = 0; i < n; i++) {
    if (out.roots.length >= most || out.breaks.length >= most || low()) {
      out.cut = true;
      break;
    }
    const [a, b, fa, fb] = [xs[i], xs[i + 1], ys[i], ys[i + 1]];
    const h = b - a;
    if (opposite(fa, fb) && Number.isFinite(fa) && Number.isFinite(fb)) cross(a, fa, b, fb, h);
    else if (o.edges !== false && Number.isFinite(fa) !== Number.isFinite(fb)) {
      const [good, bad, fg] = Number.isFinite(fa) ? [a, b, fa] : [b, a, fb];
      const [x, fx] = edge(fn, good, bad);
      if (o.meter?.spent) break;
      if (opposite(fg, fx)) cross(good, fg, x, fx, h);
      else if (fx === 0 || (Math.abs(fx) < 1e-6 * Math.abs(fg) && fg !== 0))
        add({ x, fx, kind: 'endpoint', method: 'Domain edge', steps: 50, done: true });
    }
  }

  // Valleys of |f| that may hide a touching root or a close pair.
  if (o.touch !== false && !out.cut) {
    const valleys: number[] = [];
    for (let i = 1; i < n; i++) {
      const [l, m, r] = [ys[i - 1], ys[i], ys[i + 1]];
      if (!(m !== 0 && Number.isFinite(l) && Number.isFinite(m) && Number.isFinite(r))) continue;
      if (opposite(l, m) || opposite(m, r) || l === 0 || r === 0) continue;
      const [A, M, B] = [Math.abs(l), Math.abs(m), Math.abs(r)];
      if (M <= A && M <= B && (M < A || M < B)) {
        // Skip valleys whose sides, extended, stay well clear of zero.
        const fall = Math.max(
          A - M,
          B - M,
          i > 1 ? Math.abs(ys[i - 2]) - A : 0,
          i < n - 1 ? Math.abs(ys[i + 2]) - B : 0,
        );
        if (M <= 1.5 * fall) valleys.push(i);
      }
    }
    valleys.sort((p, q) => Math.abs(ys[p]) - Math.abs(ys[q]));
    for (const i of valleys.slice(0, most)) {
      if (out.roots.length >= most || low()) {
        out.cut = true;
        break;
      }
      const s = Math.sign(ys[i]);
      const g: Fn = (t) => s * fn(t);
      const [a, b] = [xs[i - 1], xs[i + 1]];
      const h = xs[i + 1] - xs[i];
      const top = Math.max(Math.abs(ys[i - 1]), Math.abs(ys[i + 1]));
      let m = minimize(g, a, b, h * 1e-9);
      if (o.meter?.spent) {
        out.cut = true;
        break;
      }
      if (!(Math.abs(ys[i]) >= m.fx)) m = { x: xs[i], fx: Math.abs(ys[i]), steps: m.steps };
      if (m.fx > 0 && m.fx < 1e-3 * top) {
        const [x, fx] = corner(g, m.x, m.fx, h);
        m = { x, fx, steps: m.steps };
      }
      if (m.fx < 0) {
        const noise = Math.max(noiseAt(m.x), 1e-13 * top);
        if (-m.fx > noise) {
          cross(a, ys[i - 1], m.x, s * m.fx, h);
          cross(m.x, s * m.fx, b, ys[i + 1], h);
          continue;
        }
      }
      const noise = noiseAt(m.x);
      const limit = Math.max(noise, 1e-9 * top, o.local ? 0 : 1e-13 * scale);
      if (Math.abs(m.fx) <= limit && top > 100 * limit) {
        const [x, fx] = center(g, m.x, m.fx, h, Math.max(1e-6 * top, 1e4 * noise));
        add({
          x,
          fx: s * fx,
          kind: 'touching',
          method: 'Minimized |f|',
          steps: m.steps,
          done: true,
        });
      }
    }
  }

  out.roots.sort((p, q) => p.x - q.x);
  const gap = Math.max(1e-9 * span, 10 * tol);
  out.roots = out.roots.filter((r, i, all) => i === 0 || r.x - all[i - 1].x > gap);
  out.breaks.sort((p, q) => p.x - q.x);
  return out;
}

// ---------------------------------------------------------------- Extrema

export interface Turn {
  x: number;
  y: number;
  kind: 'max' | 'min';
}

/** Interior local maxima and minima. */
export function findTurns(
  fn: Fn,
  xs: number[],
  ys: number[],
  most = 20,
  meter?: Meter,
  reserve = 0,
  terms?: Fn,
): Turn[] {
  const n = xs.length - 1;
  const scale = scaleOf(ys);
  const out: Turn[] = [];
  for (let i = 1; i < n && out.length < most; i++) {
    if (meter && meter.left <= reserve) break;
    const l = ys[i - 1];
    const m = ys[i];
    if (!Number.isFinite(l) || !Number.isFinite(m) || l === m) continue;
    let j = i;
    while (j < n && ys[j + 1] === m) j++;
    if (j === n) break;
    const r = ys[j + 1];
    if (!Number.isFinite(r)) continue;
    const up = m > l && m > r;
    const down = m < l && m < r;
    if (!up && !down) continue;
    const swing = Math.max(Math.abs(m - l), Math.abs(m - r));
    if (swing <= 1e-12 * scale) {
      // On a curve spanning many decades, small swings can still be real.
      if (!terms || swing <= 1e-9 * Math.max(Math.abs(l), Math.abs(m), Math.abs(r))) continue;
      if (swing <= 1e-9 * terms(xs[i])) continue;
    }
    const kind = up ? 'max' : 'min';
    if (j > i) {
      // A plateau has no single turning point.
      i = j;
      continue;
    }
    const s = up ? -1 : 1;
    const g: Fn = (t) => s * fn(t);
    const h = xs[i + 1] - xs[i];
    const best = minimize(g, xs[i - 1], xs[i + 1], h * 1e-8);
    if (meter?.spent) break;
    let [x, y] = best.fx <= s * m ? [best.x, s * best.fx] : [xs[i], m];
    const rise = Math.max(Math.abs(m - l), Math.abs(m - r));
    const [cx, cy] = center(g, x, s * y, h, Math.max(rise * 2e-3, 1e-11 * Math.abs(y)));
    if (Math.abs(cx - x) < h * 0.05) [x, y] = [cx, s * cy];
    // Prefer a rounder position that is no worse.
    for (const c of [Math.abs(x) < 1e-7 * (xs[n] - xs[0]) ? 0 : NaN, Number(x.toPrecision(7))]) {
      if (!(c >= xs[i - 1] && c <= xs[i + 1]) || c === x) continue;
      const v = fn(c);
      if (s * v <= s * y) {
        [x, y] = [c, v];
        break;
      }
    }
    out.push({ x, y, kind });
  }
  return out;
}
