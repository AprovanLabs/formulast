// Exact real-root isolation for polynomials, in whole-number arithmetic.
import type { Node } from 'formulast/lib/expr';
import { type Curve, kids } from '../_shared/w2-expressions-numerics';

/** Integer coefficients, lowest power first, without trailing zeros. */
type P = bigint[];
/** A rational point n / d with d > 0. */
type R = { n: bigint; d: bigint };
/** A polynomial with rational coefficients: c / d. */
type Q = { c: P; d: bigint };

const MOST = 12;
const abs = (a: bigint) => (a < 0n ? -a : a);
const sgn = (a: bigint) => (a > 0n ? 1 : a < 0n ? -1 : 0);
/** Roughly how many bits a has, never fewer. */
function bits(a: bigint): number {
  a = abs(a);
  let n = 0;
  for (const k of [8192, 4096, 2048, 1024, 512, 256, 128, 64]) {
    if (a >> BigInt(k)) {
      a >>= BigInt(k);
      n += k;
    }
  }
  return n + (a >> 32n ? 64 : 32);
}

class TooBig {}
let work = 0;
const spend = (k: number) => {
  work -= k;
  if (work < 0) throw new TooBig();
};

function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  if (!a || !b) return a || b;
  spend(2 + bits(a > b ? a : b) / 32);
  while (b) [a, b] = [b, a % b];
  return a;
}
const trim = (p: P): P => {
  while (p.length && p[p.length - 1] === 0n) p.pop();
  return p;
};
const content = (p: P) => {
  let g = 0n;
  for (const k of p) {
    if (k) g = gcd(g, k);
    if (g === 1n) break;
  }
  return g || 1n;
};
const prim = (p: P): P => {
  const g = content(p);
  return g === 1n ? p : p.map((k) => k / g);
};
const top = (p: P) => p[p.length - 1];

/** A number as the decimal it prints as, so that 0.1 is exactly one tenth. */
function rat(x: number): R {
  if (Number.isSafeInteger(x)) return { n: BigInt(x), d: 1n };
  const [m, e = '0'] = String(x).split('e');
  const [w, f = ''] = m.split('.');
  const k = Number(e) - f.length;
  const n = BigInt(w + f);
  return k >= 0 ? { n: n * 10n ** BigInt(k), d: 1n } : { n, d: 10n ** BigInt(-k) };
}

const addP = (p: P, q: P, a = 1n, b = 1n): P =>
  trim(
    Array.from(
      { length: Math.max(p.length, q.length) },
      (_, i) => a * (p[i] ?? 0n) + b * (q[i] ?? 0n),
    ),
  );
function mulP(p: P, q: P): P {
  if (!p.length || !q.length) return [];
  spend(p.length * q.length);
  const r: P = new Array(p.length + q.length - 1).fill(0n);
  for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) r[i + j] += p[i] * q[j];
  return r;
}
function norm(c: P, d: bigint): Q {
  if (!c.length) return { c, d: 1n };
  if (d < 0n) [c, d] = [c.map((k) => -k), -d];
  if (d !== 1n) {
    const g = gcd(content(c), d);
    if (g !== 1n) return { c: c.map((k) => k / g), d: d / g };
  }
  return { c, d };
}
function addQ(p: Q, q: Q, s: bigint): Q {
  if (p.d === q.d) return norm(addP(p.c, q.c, 1n, s), p.d);
  return norm(addP(p.c, q.c, q.d, s * p.d), p.d * q.d);
}
const mulQ = (p: Q, q: Q): Q => norm(mulP(p.c, q.c), p.d * q.d);

function build(n: Node, c: Curve): Q {
  switch (n.op) {
    case 'num': {
      if (!Number.isFinite(n.value)) throw new TooBig();
      const r = rat(n.value);
      return norm(trim([r.n]), r.d);
    }
    case 'var': {
      if (n.name === c.name) return { c: [0n, 1n], d: 1n };
      const v = c.params.get(n.name);
      if (v === undefined) throw new TooBig();
      return build({ op: 'num', value: v }, c);
    }
    case 'neg': {
      const a = build(n.a, c);
      return { c: a.c.map((k) => -k), d: a.d };
    }
    default:
      break;
  }
  let op: string = n.op;
  let args: Node[];
  if (n.op === 'call' && n.name === 'pow') [op, args] = ['^', n.args];
  else if ('b' in n && n.op.length === 1 && '+-*/^'.includes(n.op) && n.b.op !== 'pct')
    args = [n.a, n.b];
  else throw new TooBig();
  const [a, b] = [build(args[0], c), build(args[1], c)];
  let r: Q;
  if (op === '+') r = addQ(a, b, 1n);
  else if (op === '-') r = addQ(a, b, -1n);
  else if (op === '*') r = mulQ(a, b);
  else if (op === '/') {
    if (b.c.length !== 1) throw new TooBig();
    r = norm(
      a.c.map((k) => k * b.d),
      a.d * b.c[0],
    );
  } else {
    if (b.c.length > 1 || b.d !== 1n) throw new TooBig();
    const k = b.c[0] ?? 0n;
    if (k < 0n || k > 64n) throw new TooBig();
    if ((a.c.length - 1) * Number(k) > MOST) throw new TooBig();
    r = { c: [1n], d: 1n };
    for (let i = 0; i < Number(k); i++) {
      r = mulQ(r, a);
      guard(r);
    }
  }
  guard(r);
  return r;
}
function guard(q: Q) {
  if (q.c.length - 1 > MOST) throw new TooBig();
  let m = bits(q.d);
  for (const k of q.c) m = Math.max(m, bits(k));
  if (m > 2400) throw new TooBig();
  spend(1 + m / 64);
}

// ---------------------------------------------------------------- Exact algebra

const deriv = (p: P): P => trim(p.slice(1).map((k, i) => k * BigInt(i + 1)));

/** A positive multiple of the remainder of a / b. */
function rem(a: P, b: P): P {
  let r = a.slice();
  const lb = abs(top(b));
  const sb = top(b) < 0n ? -1n : 1n;
  while (r.length >= b.length && r.length) {
    const lr = top(r);
    const w = bits(lr);
    if (w > 6000) throw new TooBig();
    spend(r.length * (1 + w / 64));
    const g = gcd(lr, lb);
    const [fr, fb] = [lb / g, (sb * lr) / g];
    const s = r.length - b.length;
    r = r.map((k, i) => k * fr - (i >= s ? fb * b[i - s] : 0n));
    trim(r);
  }
  return prim(r);
}

/** The quotient a / b when b divides a over the rationals, made primitive. */
function quo(a: P, b: P): P {
  let r = a.slice();
  const q: P = new Array(Math.max(0, a.length - b.length + 1)).fill(0n);
  const lb = abs(top(b));
  const sb = top(b) < 0n ? -1n : 1n;
  while (r.length >= b.length && r.length) {
    spend(r.length * (1 + bits(top(r)) / 64));
    const lr = top(r);
    const g = gcd(lr, lb);
    const [fr, fb] = [lb / g, (sb * lr) / g];
    const s = r.length - b.length;
    for (let i = 0; i < q.length; i++) q[i] *= fr;
    q[s] = fb;
    r = trim(r.map((k, i) => k * fr - (i >= s ? fb * b[i - s] : 0n)));
  }
  if (r.length) throw new TooBig();
  return prim(trim(q));
}

/** p, its derivative, and negated remainders. The last entry is their common divisor. */
function sturm(p: P): P[] {
  const s = [p, prim(deriv(p))];
  for (;;) {
    const r = rem(s[s.length - 2], s[s.length - 1]);
    if (!r.length) return s;
    s.push(r.map((k) => -k));
  }
}
const pgcd = (p: P) => sturm(p).pop()!;

/** Sign of p at x. */
function signAt(p: P, x: R): number {
  const w = (bits(x.n) + bits(x.d)) * p.length;
  spend(p.length * (1 + w / 128 + bits(top(p)) / 128));
  let v = top(p);
  let pw = 1n;
  for (let i = p.length - 2; i >= 0; i--) {
    pw *= x.d;
    v = v * x.n + p[i] * pw;
  }
  return sgn(v);
}

function changes(s: P[], x: R): number {
  let last = 0;
  let n = 0;
  for (const p of s) {
    const v = signAt(p, x);
    if (v && last && v !== last) n++;
    if (v) last = v;
  }
  return n;
}

// ---------------------------------------------------------------- Floating helpers

/** log2 of |a| and a mantissa, for numbers beyond the range of doubles. */
function split(a: bigint): [number, number] {
  const b = bits(a);
  const sh = Math.max(0, b - 80);
  const m = Number(abs(a) >> BigInt(sh));
  return [a < 0n ? -m : m, sh];
}
function toNum(x: R): number {
  const [m, e] = split(x.n);
  const [k, f] = split(x.d);
  return scale(m / k, e - f);
}
function scale(m: number, e: number): number {
  while (e > 1000) {
    m *= 2 ** 1000;
    e -= 1000;
  }
  while (e < -1000) {
    m *= 2 ** -1000;
    e += 1000;
  }
  return m * 2 ** e;
}
const log2 = (a: bigint) => {
  const [m, e] = split(abs(a));
  return Math.log2(m) + e;
};

/** The exact value of a double. */
function exact(x: number): R {
  if (x === 0) return { n: 0n, d: 1n };
  let e = Math.max(Math.floor(Math.log2(Math.abs(x))) - 54, -1074);
  let n = BigInt(scale(x, -e));
  while (e < 0 && n % 2n === 0n) {
    n /= 2n;
    e++;
  }
  return e >= 0 ? { n: n << BigInt(e), d: 1n } : { n, d: 1n << BigInt(-e) };
}

const cmp = (a: R, b: R) => sgn(a.n * b.d - b.n * a.d);

type Val = { m: number; e: number; sure: boolean };

/** A rough value of p(x) as m · 2^e, so that it stays finite at any scale. */
function approx(p: P) {
  const co = p.map((k) => {
    if (!k) return null;
    const [m, e] = split(k);
    return { m, e };
  });
  return (x: number): Val => {
    // Scaled Horner: keep the running value near 1 and carry its exponent.
    let [v, size, e] = [0, 0, 0];
    let [xm, xe] = [x, 0];
    if (x !== 0) {
      xe = Math.floor(Math.log2(Math.abs(x)));
      xm = scale(x, -xe);
    }
    for (let i = co.length - 1; i >= 0; i--) {
      v *= xm;
      size *= Math.abs(xm);
      e += xe;
      const c = co[i];
      if (c) {
        if (size === 0) [v, size, e] = [c.m, Math.abs(c.m), c.e];
        else {
          const top = Math.max(e, c.e);
          const [f, g] = [2 ** Math.max(-1100, e - top), 2 ** Math.max(-1100, c.e - top)];
          v = v * f + c.m * g;
          size = size * f + Math.abs(c.m) * g;
          e = top;
        }
      }
      if (size > 2 ** 200) {
        v *= 2 ** -200;
        size *= 2 ** -200;
        e += 200;
      }
    }
    return { m: v, e, sure: Math.abs(v) > 1e-11 * size };
  };
}

/** The neighboring double in direction dir. */
function next(x: number, dir: number): number {
  if (x === 0) return dir * Number.MIN_VALUE;
  const a = Math.abs(x);
  let k = Math.floor(Math.log2(a));
  if (scale(1, k) > a) k--;
  else if (scale(1, k + 1) <= a) k++;
  const inward = dir * x < 0 && scale(1, k) === a;
  return x + dir * scale(1, Math.max(-1074, k - 52 - (inward ? 1 : 0)));
}

/** A point strictly between a and b, geometric when they are far apart. */
function middle(a: number, b: number): number {
  if (a < 0 && b > 0) return 0;
  const [s, l, h] = a >= 0 ? [1, a, b] : [-1, -b, -a];
  if (l > 0 && h > 4 * l) return s * Math.sqrt(l) * Math.sqrt(h);
  if (l === 0 && h > 1e-300) return s * (h > 1e6 ? 1 : h / 1024);
  return s * (l + (h - l) / 2);
}

export interface PolyRoot {
  x: number;
  times: number;
}

/**
 * Every distinct real root of left − right in [lo, hi], or null when the equation is
 * not a polynomial of modest size. `flat` marks an identity.
 */
export function solvePoly(
  L: Curve,
  R_: Curve,
  lo: number,
  hi: number,
): { roots: PolyRoot[]; flat: boolean } | null {
  work = 60000;
  try {
    if (!isPoly(L.ast) || !isPoly(R_.ast)) return null;
    let f = prim(addQ(build(L.ast, L), build(R_.ast, R_), -1n).c);
    if (!f.length) return { roots: [], flat: true };
    const roots: PolyRoot[] = [];
    let z = 0;
    while (f[z] === 0n) z++;
    if (z) {
      if (lo <= 0 && hi >= 0) roots.push({ x: 0, times: z });
      f = f.slice(z);
    }
    if (f.length < 2) return { roots, flat: false };

    // layers[k] holds the roots repeated more than k times.
    const layers: P[] = [f];
    let seq = sturm(f);
    let h = seq[seq.length - 1];
    while (h.length > 1) {
      layers.push(h);
      if (h.length === 2) break;
      h = pgcd(h);
    }
    if (layers.length > 1) seq = seq.map((p) => quo(p, layers[1]));
    const s = seq[0];
    const times = (test: (p: P) => boolean) => {
      let k = 1;
      while (k < layers.length && test(layers[k])) k++;
      return k;
    };

    const A = rat(lo);
    const B = rat(hi);
    const on = (x: R) => times((p) => signAt(p, x) === 0);
    if (signAt(s, A) === 0) roots.push({ x: lo, times: on(A) });
    // Fujiwara bound: no root lies farther out.
    const lead = log2(top(s));
    let bound = -Infinity;
    for (let i = 0; i < s.length - 1; i++)
      if (s[i]) bound = Math.max(bound, (log2(s[i]) - lead) / (s.length - 1 - i));
    const reach = 2 ** Math.min(1000, Math.ceil(bound) + 2);
    const ev = approx(s);

    const stack: [R, R, number, number][] = [[A, B, changes(seq, A), changes(seq, B)]];
    while (stack.length) {
      const [a, b, ca, cb] = stack.pop()!;
      const count = ca - cb; // roots in (a, b]
      if (count < 0) throw new TooBig();
      if (count === 0) continue;
      const [fa, fb] = [toNum(a), toNum(b)];
      if (count === 1) {
        if (signAt(s, b) === 0) {
          roots.push({ x: b === B ? hi : fb, times: on(b) });
          continue;
        }
        const [x, l, r] = refine(s, ev, a, b);
        const k = times((p) => {
          const u = signAt(p, l);
          const w = signAt(p, r);
          return (u === 0 && cmp(l, a) > 0) || (w === 0 && cmp(r, b) < 0) || u * w < 0;
        });
        roots.push({ x: Math.min(hi, Math.max(lo, x)), times: k });
        continue;
      }
      let m = middle(Math.max(fa, -reach), Math.min(fb, reach));
      if (!Number.isFinite(m)) m = fa;
      let M = exact(m);
      if (cmp(M, a) <= 0 || cmp(M, b) >= 0) {
        m = middle(fa, fb);
        M = exact(m);
        if (cmp(M, a) <= 0 || cmp(M, b) >= 0) throw new TooBig();
      }
      const cm = changes(seq, M);
      stack.push([M, b, cm, cb], [a, M, ca, cm]);
    }
    roots.sort((p, q) => p.x - q.x);
    for (let i = 1; i < roots.length; i++) if (!(roots[i].x > roots[i - 1].x)) throw new TooBig();
    return { roots, flat: false };
  } catch (e) {
    if (e instanceof TooBig) return null;
    throw e;
  }
}

function isPoly(n: Node): boolean {
  if (n.op === 'num' || n.op === 'var') return true;
  if (n.op === 'neg') return isPoly(n.a);
  if (n.op === 'call') return n.name === 'pow' && kids(n).every(isPoly);
  return 'b' in n && n.op.length === 1 && '+-*/^'.includes(n.op) && isPoly(n.a) && isPoly(n.b);
}

/** Narrows the single root of s in (a, b) to neighboring doubles. */
function refine(s: P, ev: (x: number) => Val, a: R, b: R): [number, R, R] {
  // Just right of a, which may itself be a root.
  const sa = signAt(s, a) || signAt(deriv(s), a);
  let [l, r] = [toNum(a), toNum(b)];
  if (cmp(exact(l), a) < 0) l = next(l, 1);
  if (cmp(exact(r), b) > 0) r = next(r, -1);
  if (!(l < r)) return [l === r ? l : toNum(a), a, b];
  const side = (x: number) => {
    const v = signAt(s, exact(x));
    return v === 0 ? 0 : v === sa ? -1 : 1;
  };
  if (cmp(exact(l), a) > 0 && side(l) >= 0) return [l, a, exact(l)];
  if (side(r) <= 0) return [r, exact(r), b];

  const at = (v: Val, e: number) => v.m * 2 ** Math.max(-1100, v.e - e);
  let [vl, vr] = [ev(l), ev(r)];
  let [wl, wr] = [1, 1];
  let last = 0;
  let slow = 0;
  for (let i = 0; i < 300 && next(l, 1) < r; i++) {
    const e = Math.max(vl.e, vr.e);
    const [fl, fr] = [at(vl, e) * wl, at(vr, e) * wr];
    const wide =
      (l < 0 && r > 0) ||
      Math.max(Math.abs(l), Math.abs(r)) > 2 * Math.min(Math.abs(l), Math.abs(r));
    let m = NaN;
    const guess = !wide && slow < 4 && i % 8 !== 7 && fl * fr < 0;
    if (guess) {
      m = l + (r - l) * (fl / (fl - fr));
      if (m === l) m = next(l, 1);
      else if (m === r) m = next(r, -1);
    }
    if (!(m > l && m < r)) m = middle(l, r);
    if (!(m > l && m < r)) break;
    const vm = ev(m);
    const sd = vm.sure ? (Math.sign(vm.m) === sa ? -1 : 1) : side(m);
    if (sd === 0) return [m, exact(m), exact(m)];
    const before = r - l;
    if (sd < 0) {
      [l, vl, wl] = [m, vm, 1];
      if (last < 0) wr /= 2;
    } else {
      [r, vr, wr] = [m, vm, 1];
      if (last > 0) wl /= 2;
    }
    last = sd;
    slow = guess && r - l > before / 2 ? slow + 1 : 0;
  }
  // Confirm with exact signs.
  if (side(l) !== -1 || side(r) !== 1) throw new TooBig();
  // Finish by plain bisection if interpolation stalled.
  for (let i = 0; i < 2200 && next(l, 1) < r; i++) {
    const m = middle(l, r);
    if (!(m > l && m < r)) break;
    const sd = side(m);
    if (sd === 0) return [m, exact(m), exact(m)];
    if (sd < 0) l = m;
    else r = m;
  }
  const [L, H] = [exact(l), exact(r)];
  const half: R = { n: L.n * H.d + H.n * L.d, d: 2n * L.d * H.d };
  return [signAt(s, half) === sa ? r : l, L, H];
}
