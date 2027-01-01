// Exact null spaces of integer matrices.

export type Vec = bigint[];

const abs = (a: bigint) => (a < 0n ? -a : a);
export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Divides out the common factor. */
export function reduce(v: Vec): Vec {
  let g = 0n;
  for (const a of v) g = gcd(g, a);
  return g > 1n ? v.map((a) => a / g) : v;
}

/** Integer basis of {x : A x = 0}, by fraction-free Gauss–Jordan elimination. */
export function nullSpace(A: Vec[], n: number): Vec[] {
  const M = A.map((r) => r.slice());
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < n && r < M.length; c++) {
    let p = r;
    while (p < M.length && M[p][c] === 0n) p++;
    if (p === M.length) continue;
    [M[r], M[p]] = [M[p], M[r]];
    const piv = M[r][c];
    for (let i = 0; i < M.length; i++) {
      if (i === r || M[i][c] === 0n) continue;
      const f = M[i][c];
      M[i] = reduce(M[i].map((a, j) => a * piv - f * M[r][j]));
    }
    pivots.push(c);
    r++;
  }
  const basis: Vec[] = [];
  for (let c = 0; c < n; c++) {
    if (pivots.includes(c)) continue;
    // x_p = −M[i][c] / M[i][p] · x_c
    let den = 1n;
    pivots.forEach((p, i) => {
      if (M[i][c] !== 0n) {
        const d = abs(M[i][p]);
        den = (den / gcd(den, d)) * d;
      }
    });
    const v: Vec = new Array(n).fill(0n);
    v[c] = den;
    pivots.forEach((p, i) => {
      v[p] = (-M[i][c] * den) / M[i][p];
    });
    basis.push(reduce(v));
  }
  return basis;
}

/**
 * Finds integers x ≥ 1 with A x = 0, or null if none exist. Phase one of the simplex
 * method on y = x − 1 ≥ 0, in exact integer arithmetic with Bland's rule.
 */
export function positive(A: Vec[], n: number): Vec | null {
  // Dependent rows are harmless: their artificials stay in the basis at zero.
  const rows = A;
  const rank = rows.length;
  const w = n + rank;
  // Tableau: columns y, artificials, rhs. All entries share the denominator `den`.
  const T: Vec[] = rows.map((row, i) => {
    let b = -row.reduce((s, a) => s + a, 0n);
    const sg = b < 0n ? -1n : 1n;
    b *= sg;
    const t: Vec = new Array(w + 1).fill(0n);
    for (let j = 0; j < n; j++) t[j] = sg * row[j];
    t[n + i] = 1n;
    t[w] = b;
    return t;
  });
  const basis = rows.map((_, i) => n + i);
  // Reduced costs for minimizing the artificials.
  const cost: Vec = new Array(w + 1).fill(0n);
  for (const t of T) for (let j = 0; j <= w; j++) if (j < n || j === w) cost[j] -= t[j];
  T.push(cost);
  let den = 1n;
  for (let it = 0; it < 2000; it++) {
    let c = 0;
    while (c < n && T[rank][c] >= 0n) c++;
    if (c === n) break;
    let r = -1;
    for (let i = 0; i < rank; i++) {
      if (T[i][c] <= 0n) continue;
      if (r < 0) r = i;
      else {
        const d = T[i][w] * T[r][c] - T[r][w] * T[i][c];
        if (d < 0n || (d === 0n && basis[i] < basis[r])) r = i;
      }
    }
    if (r < 0) return null;
    const p = T[r][c];
    for (let i = 0; i <= rank; i++) {
      if (i === r) continue;
      const f = T[i][c];
      T[i] = T[i].map((a, j) => (a * p - f * T[r][j]) / den);
    }
    den = p;
    basis[r] = c;
  }
  if (T[rank][w] !== 0n) return null;
  const x: Vec = new Array(n).fill(den);
  basis.forEach((j, i) => {
    if (j < n) x[j] += T[i][w];
  });
  return reduce(x);
}

/** A few distinct small positive solutions of an underdetermined system. */
export function alternatives(basis: Vec[], found: Vec, limit: number): Vec[] {
  const seen = new Map<string, Vec>();
  const keep = (v: Vec) => {
    if (v.every((a) => a > 0n)) {
      const r = reduce(v);
      seen.set(r.join(','), r);
    }
  };
  keep(found);
  const n = found.length;
  const d = basis.length;
  const mix = (base: Vec | null, w: number[]) => {
    const v: Vec = base ? base.slice() : new Array(n).fill(0n);
    for (let k = 0; k < d; k++)
      if (w[k]) for (let j = 0; j < n; j++) v[j] += BigInt(w[k]) * basis[k][j];
    return v;
  };
  const reach = d === 2 ? 6 : d === 3 ? 3 : 1;
  const side = 2 * reach + 1;
  const dims = Math.min(d, 5);
  const total = side ** dims;
  for (let code = 0; code < total; code++) {
    const w: number[] = new Array(d).fill(0);
    let c = code;
    for (let k = 0; k < dims; k++) {
      w[k] = (c % side) - reach;
      c = Math.floor(c / side);
    }
    keep(mix(null, w));
  }
  for (let k = 0; k < d; k++)
    for (const s of [-2, -1, 1, 2, 3]) {
      const w: number[] = new Array(d).fill(0);
      w[k] = s;
      keep(mix(found, w));
      keep(
        mix(
          found.map((a) => 2n * a),
          w,
        ),
      );
    }
  const size = (v: Vec) => v.reduce((s, a) => s + a, 0n);
  return [...seen.values()]
    .map((v) => ({ v, s: size(v) }))
    .sort((p, q) => (p.s < q.s ? -1 : p.s > q.s ? 1 : 0))
    .slice(0, limit)
    .map((p) => p.v);
}
