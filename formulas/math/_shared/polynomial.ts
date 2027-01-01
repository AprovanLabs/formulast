import { check, f } from 'formulast';
import { superscript } from './decimal';
import { abs, bgcd } from './num';

// Exact fractions

export type Q = { n: bigint; d: bigint };

export function q(n: bigint, d = 1n): Q {
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = bgcd(n, d);
  return g > 1n ? { n: n / g, d: d / g } : { n, d };
}
export const ZERO: Q = { n: 0n, d: 1n };
export const ONE: Q = { n: 1n, d: 1n };
export const add = (a: Q, b: Q) =>
  a.d === b.d ? q(a.n + b.n, a.d) : q(a.n * b.d + b.n * a.d, a.d * b.d);
export const neg = (a: Q): Q => ({ n: -a.n, d: a.d });
export const sub = (a: Q, b: Q) => add(a, neg(b));
export const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
export const cmp = (a: Q, b: Q) => {
  const x = a.n * b.d - b.n * a.d;
  return x < 0n ? -1 : x > 0n ? 1 : 0;
};
export const qText = (a: Q) => (a.d === 1n ? String(a.n) : `${a.n}/${a.d}`);
export const qNum = (a: Q) => Number(a.n) / Number(a.d);

/** Reads an integer, decimal, or fraction exactly. */
export function readQ(text: string, field: string, digits = 12): Q {
  const t = text.trim().replace(/[−–]/g, '-');
  const fr = /^([-+]?)(\d+)\/(\d+)$/.exec(t);
  if (fr) {
    check(
      fr[2].length <= digits && fr[3].length <= digits,
      `Use at most ${digits} digits in each number.`,
      field,
    );
    check(BigInt(fr[3]) !== 0n, 'A fraction can’t have 0 as its denominator.', field);
    return q(BigInt(fr[1] + fr[2]), BigInt(fr[3]));
  }
  const m = /^([-+]?)(\d*)(?:\.(\d*))?$/.exec(t);
  check(
    m && (m[2] || m[3]),
    `“${text.slice(0, 20)}” isn’t a number. Use forms like 3, -1.5, or 2/3.`,
    field,
  );
  const frac = (m[3] ?? '').replace(/0+$/, '');
  const all = (m[2] + frac).replace(/^0+/, '');
  check(
    all.length <= digits && frac.length <= digits,
    `Use at most ${digits} digits in each number.`,
    field,
  );
  return q(BigInt(m[1] + (all || '0')), 10n ** BigInt(frac.length));
}

// Polynomials, lowest power first

export type P = Q[];
export type Z = bigint[];

export const trimP = (p: P): P => {
  let n = p.length;
  while (n > 0 && p[n - 1].n === 0n) n--;
  return n === p.length ? p : p.slice(0, n);
};
export const trimZ = (p: Z): Z => {
  let n = p.length;
  while (n > 0 && p[n - 1] === 0n) n--;
  return n === p.length ? p : p.slice(0, n);
};
export const deg = (p: unknown[]) => p.length - 1;

export const polyField = (label: string, maxDeg: number) =>
  f.text({
    label,
    help: `Coefficients from the highest power down, with 0 for missing terms: 2, 0, -3 is 2x² − 3. Up to degree ${maxDeg}.`,
    maxLength: 600,
  });

export function readPoly(text: string, field: string, maxDeg: number, digits = 12): P {
  const parts = text
    .replace(/[[\]()]/g, ' ')
    .split(/[\s,;]+/)
    .filter(Boolean);
  check(parts.length > 0, 'Enter the coefficients, highest power first.', field);
  const p = trimP(parts.map((s) => readQ(s, field, digits)).reverse());
  check(deg(p) <= maxDeg, `Use a polynomial of degree ${maxDeg} or less.`, field);
  return p;
}

export function addP(a: P, b: P, sign = 1): P {
  const n = Math.max(a.length, b.length);
  const r: P = [];
  for (let i = 0; i < n; i++) r.push((sign > 0 ? add : sub)(a[i] ?? ZERO, b[i] ?? ZERO));
  return trimP(r);
}
export function mulP(a: P, b: P): P {
  if (!a.length || !b.length) return [];
  const r: P = new Array(a.length + b.length - 1).fill(ZERO);
  a.forEach((x, i) => {
    if (x.n === 0n) return;
    b.forEach((y, j) => {
      if (y.n !== 0n) r[i + j] = add(r[i + j], mul(x, y));
    });
  });
  return trimP(r);
}
export function divP(a: P, b: P): [P, P] {
  const r = a.slice();
  const db = deg(b);
  const quo: P = new Array(Math.max(0, deg(a) - db + 1)).fill(ZERO);
  for (let k = quo.length - 1; k >= 0; k--) {
    const c = div(r[k + db], b[db]);
    quo[k] = c;
    if (c.n !== 0n) for (let j = 0; j <= db; j++) r[k + j] = sub(r[k + j], mul(c, b[j]));
  }
  return [trimP(quo), trimP(r.slice(0, Math.min(db, r.length)))];
}
export const evalP = (p: P, x: Q) => p.reduceRight((s, c) => add(mul(s, x), c), ZERO);

export const toP = (z: Z): P => z.map((n) => ({ n, d: 1n }));

/** Splits off a rational content so the rest has coprime integer coefficients and a positive lead. */
export function primitive(p: P): { c: Q; z: Z } {
  if (!p.length) return { c: ZERO, z: [] };
  let L = 1n;
  for (const x of p) L = (L / bgcd(L, x.d)) * x.d;
  const ints = p.map((x) => x.n * (L / x.d));
  let g = 0n;
  for (const x of ints) g = bgcd(g, x);
  if (ints[ints.length - 1] < 0n) g = -g;
  return { c: q(g, L), z: ints.map((x) => x / g) };
}
export function primZ(z: Z): Z {
  let g = 0n;
  for (const x of z) g = bgcd(g, x);
  if (g === 0n) return z;
  if (z[z.length - 1] < 0n) g = -g;
  return g === 1n ? z : z.map((x) => x / g);
}

export function mulZ(a: Z, b: Z): Z {
  const r: Z = new Array(a.length + b.length - 1).fill(0n);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) r[i + j] += a[i] * b[j];
  return trimZ(r);
}
/** Exact quotient, or null when b doesn't divide a over the integers. */
export function divZ(a: Z, b: Z): Z | null {
  const db = deg(b);
  if (deg(a) < db) return null;
  if (b[0] !== 0n && a[0] % b[0] !== 0n) return null;
  const r = a.slice();
  const quo: Z = new Array(deg(a) - db + 1).fill(0n);
  for (let k = quo.length - 1; k >= 0; k--) {
    const top = r[k + db];
    if (top % b[db] !== 0n) return null;
    const c = top / b[db];
    quo[k] = c;
    if (c !== 0n) for (let j = 0; j <= db; j++) r[k + j] -= c * b[j];
  }
  for (let j = 0; j < db; j++) if (r[j] !== 0n) return null;
  return quo;
}
/** Primitive remainder of pseudo-division. */
function remZ(a: Z, b: Z): Z {
  let r = a.slice();
  const db = deg(b);
  while (r.length && deg(r) >= db) {
    const k = deg(r) - db;
    const c = r[deg(r)];
    for (let i = 0; i < r.length; i++) r[i] *= b[db];
    for (let j = 0; j <= db; j++) r[k + j] -= c * b[j];
    r = primZ(trimZ(r));
  }
  return r;
}
/** Primitive gcd of two integer polynomials. */
export function gcdZ(a: Z, b: Z): Z {
  a = primZ(a);
  b = primZ(b);
  while (b.length) [a, b] = [b, remZ(a, b)];
  return a;
}
export const derivZ = (a: Z): Z => a.slice(1).map((c, i) => c * BigInt(i + 1));

// Writing

const power = (k: number) => (k === 0 ? '' : k === 1 ? 'x' : `x${superscript(k)}`);

export function polyText(p: P): string {
  let s = '';
  for (let k = p.length - 1; k >= 0; k--) {
    const c = p[k];
    if (c.n === 0n) continue;
    const m: Q = { n: abs(c.n), d: c.d };
    let body: string;
    if (k === 0) body = qText(m);
    else if (m.n === 1n && m.d === 1n) body = power(k);
    else body = (m.d === 1n ? String(m.n) : `(${qText(m)})`) + power(k);
    if (!s) s = (c.n < 0n ? '-' : '') + body;
    else s += (c.n < 0n ? ' - ' : ' + ') + body;
  }
  return s || '0';
}
export const zText = (z: Z) => polyText(toP(z));
export const terms = (p: P) => p.filter((c) => c.n !== 0n).length;
/** Wraps a polynomial in parentheses when it has several terms or a leading minus. */
export const wrap = (p: P) =>
  terms(p) > 1 || p[p.length - 1]?.n < 0n ? `(${polyText(p)})` : polyText(p);
export const coeffList = (p: P) => (p.length ? p.slice().reverse().map(qText).join(', ') : '0');
