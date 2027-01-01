import { refuse, seeded } from 'formulast';
import { superscript } from './decimal';
import { abs } from './num';
import {
  deg,
  derivZ,
  divZ,
  gcdZ,
  mulZ,
  primZ,
  type Q,
  qText,
  terms,
  toP,
  trimZ,
  type Z,
  zText,
} from './polynomial';

export type Factor = { z: Z; m: number };

// Polynomials modulo a small prime, lowest power first.

type M = number[];
const trimM = (a: M) => {
  let n = a.length;
  while (n > 0 && a[n - 1] === 0) n--;
  return a.slice(0, n);
};

function field(p: number) {
  const md = (x: number) => ((x % p) + p) % p;
  const inv = (a: number) => {
    let r = 1;
    let b = md(a);
    for (let e = p - 2; e > 0; e >>= 1) {
      if (e & 1) r = (r * b) % p;
      b = (b * b) % p;
    }
    return r;
  };
  const sub = (a: M, b: M) =>
    trimM(
      Array.from({ length: Math.max(a.length, b.length) }, (_, i) => md((a[i] ?? 0) - (b[i] ?? 0))),
    );
  const mul = (a: M, b: M): M => {
    if (!a.length || !b.length) return [];
    const r = new Array<number>(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x) for (let j = 0; j < b.length; j++) r[i + j] = (r[i + j] + x * b[j]) % p;
    }
    return trimM(r);
  };
  const divmod = (a: M, b: M): [M, M] => {
    const db = b.length - 1;
    if (a.length <= db) return [[], a.slice()];
    const r = a.slice();
    const quo = new Array<number>(a.length - db).fill(0);
    const iv = inv(b[db]);
    for (let k = quo.length - 1; k >= 0; k--) {
      const c = (r[k + db] * iv) % p;
      quo[k] = c;
      if (c) for (let j = 0; j <= db; j++) r[k + j] = md(r[k + j] - c * b[j]);
    }
    return [trimM(quo), trimM(r.slice(0, db))];
  };
  const monic = (a: M) => {
    if (!a.length) return a;
    const iv = inv(a[a.length - 1]);
    return a.map((x) => (x * iv) % p);
  };
  const gcd = (a: M, b: M): M => {
    while (b.length) [a, b] = [b, divmod(a, b)[1]];
    return monic(a);
  };
  const powmod = (a: M, e: bigint, m: M): M => {
    let r: M = [1];
    let b = divmod(a, m)[1];
    while (e > 0n) {
      if (e & 1n) r = divmod(mul(r, b), m)[1];
      e >>= 1n;
      if (e > 0n) b = divmod(mul(b, b), m)[1];
    }
    return r;
  };
  /** s with s·a ≡ 1 mod b. */
  const inverse = (a: M, b: M): M => {
    let [r0, r1, s0, s1]: M[] = [b, a, [], [1]];
    while (r1.length) {
      const [quo, r] = divmod(r0, r1);
      [r0, r1, s0, s1] = [r1, r, s1, sub(s0, mul(quo, s1))];
    }
    const iv = inv(r0[0]);
    return s0.map((x) => (x * iv) % p);
  };
  return { md, inv, sub, mul, divmod, monic, gcd, powmod, inverse };
}
type Field = ReturnType<typeof field>;

const toM = (z: Z, p: number) => {
  const P = BigInt(p);
  return trimM(z.map((c) => Number(((c % P) + P) % P)));
};

function equalDegree(F: Field, p: number, g: M, d: number, rnd: () => number, out: M[]) {
  if (g.length - 1 === d) {
    out.push(g);
    return;
  }
  const e = (BigInt(p) ** BigInt(d) - 1n) / 2n;
  for (let tries = 0; tries < 60; tries++) {
    const a = trimM(Array.from({ length: g.length - 1 }, () => Math.floor(rnd() * p)));
    if (a.length < 2) continue;
    const h = F.gcd(g, F.sub(F.powmod(a, e, g), [1]));
    if (h.length > 1 && h.length < g.length) {
      equalDegree(F, p, h, d, rnd, out);
      equalDegree(F, p, F.monic(F.divmod(g, h)[0]), d, rnd, out);
      return;
    }
  }
  refuse('This polynomial couldn’t be factored. Try smaller coefficients.');
}

/** Degrees of the irreducible factors mod p, and the distinct-degree pieces. */
function distinctDegree(F: Field, p: number, f: M) {
  const pieces: [M, number][] = [];
  let g = f;
  let w: M = [0, 1];
  for (let d = 1; 2 * d <= g.length - 1; d++) {
    w = F.powmod(w, BigInt(p), g);
    const h = F.gcd(g, F.sub(w, [0, 1]));
    if (h.length > 1) {
      pieces.push([h, d]);
      g = F.divmod(g, h)[0];
      if (g.length > 1) w = F.divmod(w, g)[1];
    }
  }
  if (g.length > 1) pieces.push([g, g.length - 1]);
  return pieces;
}

const subZ = (a: Z, b: Z) =>
  trimZ(
    Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0n) - (b[i] ?? 0n)),
  );

/** Lifts f ≡ g·h mod p to modulus p^k by linear Hensel steps. g and h are monic. */
function lift(F: Field, p: number, f: Z, g: M, h: M, k: number): [Z, Z] {
  const s = F.inverse(g, h);
  let G = g.map(BigInt);
  let H = h.map(BigInt);
  let mod = BigInt(p);
  for (let i = 1; i < k; i++, mod *= BigInt(p)) {
    const e = toM(
      subZ(f, mulZ(G, H)).map((c) => c / mod),
      p,
    );
    if (!e.length) continue;
    const b = F.divmod(F.mul(s, e), h)[1];
    const c = F.divmod(F.sub(e, F.mul(b, g)), h)[0];
    G = G.map((v, j) => v + BigInt(c[j] ?? 0) * mod);
    H = H.map((v, j) => v + BigInt(b[j] ?? 0) * mod);
  }
  return [G, H];
}

const PRIMES = [
  13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107,
  109, 113,
];

/** Irreducible factors of a primitive, square-free polynomial (Zassenhaus). */
function split(f: Z): Z[] {
  const n = deg(f);
  if (n <= 1) return [f];
  let best: { p: number; F: Field; fm: M; pieces: [M, number][]; count: number } | null = null;
  let tried = 0;
  for (const p of PRIMES) {
    const fm = toM(f, p);
    if (fm.length !== f.length) continue;
    const F = field(p);
    const df = trimM(fm.slice(1).map((c, i) => (c * (i + 1)) % p));
    if (F.gcd(fm, df).length > 1) continue;
    const mon = F.monic(fm);
    const pieces = distinctDegree(F, p, mon);
    const count = pieces.reduce((s, [h, d]) => s + (h.length - 1) / d, 0);
    if (count === 1) return [f];
    if (!best || count < best.count) best = { p, F, fm: mon, pieces, count };
    if (++tried >= 3) break;
  }
  if (!best) refuse('This polynomial couldn’t be factored. Try smaller coefficients.');
  const { p, F, fm, pieces } = best;
  const rnd = seeded(12345);
  const mods: M[] = [];
  for (const [h, d] of pieces) equalDegree(F, p, F.monic(h), d, rnd, mods);

  // Lift past twice the Mignotte bound times the leading coefficient.
  const lead = f[n];
  let norm = 0n;
  for (const c of f) norm += abs(c);
  const bound = 2n * lead * norm * (1n << BigInt(n));
  let k = 1;
  let mod = BigInt(p);
  while (mod <= bound) {
    mod *= BigInt(p);
    k++;
  }
  // f scaled to be monic mod p; keep it scaled by the inverse of the lead mod `mod`.
  let invLead = BigInt(F.inv(toM([lead], p)[0]));
  for (let i = 0; i < 6; i++) invLead = (((invLead * (2n - lead * invLead)) % mod) + mod) % mod;
  let rest = f.map((c) => (c * invLead) % mod);
  let lifted: Z[] = [];
  let restM = fm;
  for (let i = 0; i < mods.length - 1; i++) {
    restM = F.divmod(restM, mods[i])[0];
    const [G, H] = lift(F, p, rest, mods[i], restM, k);
    lifted.push(G);
    rest = H;
  }
  lifted.push(rest);

  const half = mod / 2n;
  const sym = (c: bigint) => {
    const r = ((c % mod) + mod) % mod;
    return r > half ? r - mod : r;
  };
  const mulMod = (a: Z, b: Z) => mulZ(a, b).map((c) => c % mod);
  const out: Z[] = [];
  let g = f;
  for (let size = 1; 2 * size <= lifted.length; size++) {
    const idx = Array.from({ length: size }, (_, i) => i);
    let found = false;
    while (!found) {
      let prod: Z = [g[deg(g)]];
      for (const i of idx) prod = mulMod(prod, lifted[i]);
      const cand = primZ(prod.map(sym));
      const quo = divZ(g, cand);
      if (quo) {
        out.push(cand);
        g = quo;
        lifted = lifted.filter((_, i) => !idx.includes(i));
        found = true;
        break;
      }
      let i = size - 1;
      while (i >= 0 && idx[i] === lifted.length - size + i) i--;
      if (i < 0) break;
      idx[i]++;
      for (let j = i + 1; j < size; j++) idx[j] = idx[j - 1] + 1;
    }
    if (found) size--;
  }
  out.push(primZ(g));
  return out;
}

function order(a: Factor, b: Factor) {
  if (a.z.length !== b.z.length) return a.z.length - b.z.length;
  for (let i = a.z.length - 1; i >= 0; i--) if (a.z[i] !== b.z[i]) return a.z[i] < b.z[i] ? -1 : 1;
  return 0;
}

/** Factors a primitive integer polynomial completely over the integers. */
export function factorZ(f: Z): Factor[] {
  const out: Factor[] = [];
  let shift = 0;
  while (f[shift] === 0n) shift++;
  if (shift) out.push({ z: [0n, 1n], m: shift });
  f = f.slice(shift);
  if (deg(f) < 1) return out;
  // Yun's square-free decomposition.
  let c = gcdZ(f, derivZ(f));
  let w = divZ(f, c)!;
  for (let m = 1; deg(w) > 0; m++) {
    const y = gcdZ(w, c);
    const z = divZ(w, y)!;
    if (deg(z) > 0) for (const part of split(z)) out.push({ z: part, m });
    w = y;
    c = divZ(c, y)!;
  }
  return out.sort(order);
}

export function factorText({ z, m }: Factor, alone = false) {
  const p = toP(z);
  const body = zText(z);
  const simple = terms(p) === 1 && z[z.length - 1] === 1n;
  const inner = simple || (alone && m === 1) ? body : `(${body})`;
  return m === 1 ? inner : inner + superscript(m);
}

export function productText(c: Q, fs: Factor[]) {
  if (!fs.length) return qText(c);
  const unit = abs(c.n) === 1n && c.d === 1n;
  const head = unit ? (c.n < 0n ? '-' : '') : c.d === 1n ? String(c.n) : `(${qText(c)})`;
  return head + fs.map((x) => factorText(x, fs.length === 1 && head === '')).join('');
}
