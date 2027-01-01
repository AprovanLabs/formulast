// Least squares by Householder QR on centered columns scaled to unit length.

/** A column whose remaining length falls below this share is collinear (the cutoff in R's lm). */
export const COLLINEAR = 1e-7;

export interface Fit {
  /** Coefficients for the scaled columns. */
  beta: number[];
  /** Inverse of R, row by row. */
  rinv: number[][];
  /** Leverage of each row, intercept included. */
  leverage: number[];
  /** Rows of the thin Q, one array per column. */
  q: Float64Array[];
  resid: Float64Array;
  sse: number;
}

function norm(a: Float64Array, from: number) {
  let s = 0;
  for (let i = from; i < a.length; i++) s += a[i] * a[i];
  return Math.sqrt(s);
}

function reflect(v: Float64Array, k: number, a: Float64Array) {
  let s = 0;
  for (let i = k; i < a.length; i++) s += v[i] * a[i];
  s *= 2;
  for (let i = k; i < a.length; i++) a[i] -= s * v[i];
}

/**
 * Fits centered `y` on unit-length centered columns. Returns the index of the first
 * collinear column instead when there is one.
 */
export function leastSquares(cols: Float64Array[], y: ArrayLike<number>): Fit | number {
  const n = y.length;
  const p = cols.length;
  const a = cols.map((c) => c.slice());
  const qty = Float64Array.from(y);
  const vs: Float64Array[] = [];
  const R = cols.map(() => new Array<number>(p).fill(0));
  for (let k = 0; k < p; k++) {
    const len = norm(a[k], k);
    if (len < COLLINEAR) return k;
    const alpha = a[k][k] > 0 ? -len : len;
    const v = a[k].slice();
    v[k] -= alpha;
    const vn = norm(v, k);
    for (let i = k; i < n; i++) v[i] /= vn;
    vs.push(v);
    R[k][k] = alpha;
    for (let j = k + 1; j < p; j++) {
      reflect(v, k, a[j]);
      R[k][j] = a[j][k];
    }
    reflect(v, k, qty);
  }
  const rinv = cols.map(() => new Array<number>(p).fill(0));
  for (let c = 0; c < p; c++)
    for (let i = c; i >= 0; i--) {
      let s = i === c ? 1 : 0;
      for (let j = i + 1; j <= c; j++) s -= R[i][j] * rinv[j][c];
      rinv[i][c] = s / R[i][i];
    }
  const beta = rinv.map((row) => row.reduce((t, x, j) => t + x * qty[j], 0));
  const resid = new Float64Array(n);
  let sse = 0;
  for (let i = 0; i < n; i++) {
    let e = y[i];
    for (let j = 0; j < p; j++) e -= cols[j][i] * beta[j];
    resid[i] = e;
    sse += e * e;
  }
  const q = cols.map((_, j) => {
    const e = new Float64Array(n);
    e[j] = 1;
    for (let k = j; k >= 0; k--) reflect(vs[k], k, e);
    return e;
  });
  const leverage: number[] = [];
  for (let i = 0; i < n; i++) {
    let h = 1 / n;
    for (let j = 0; j < p; j++) h += q[j][i] * q[j][i];
    leverage.push(h);
  }
  return { beta, rinv, leverage, q, resid, sse };
}

/** (X'X)⁻¹ for the scaled columns. */
export function gramInverse(rinv: number[][]): number[][] {
  const p = rinv.length;
  return rinv.map((ri) =>
    rinv.map((rj) => {
      let s = 0;
      for (let k = 0; k < p; k++) s += ri[k] * rj[k];
      return s;
    }),
  );
}

/**
 * HC3 sandwich covariance of [intercept, ...scaled coefficients]. `shift[j]` turns a scaled
 * coefficient into its share of the intercept: intercept = ȳ − Σ shift[j] β[j].
 */
export function robustCovariance(fit: Fit, shift: number[]): number[][] {
  const { q, rinv, resid, leverage } = fit;
  const n = resid.length;
  const p = q.length;
  // Meat in the coordinates of Q, with the intercept direction first.
  const meat = Array.from({ length: p + 1 }, () => new Array<number>(p + 1).fill(0));
  const row = new Float64Array(p + 1);
  row[0] = 1 / Math.sqrt(n);
  for (let i = 0; i < n; i++) {
    const e = resid[i] / (1 - leverage[i]);
    const w = e * e;
    for (let j = 0; j < p; j++) row[j + 1] = q[j][i];
    for (let a = 0; a <= p; a++) {
      const wa = w * row[a];
      for (let b = a; b <= p; b++) meat[a][b] += wa * row[b];
    }
  }
  for (let a = 0; a <= p; a++) for (let b = 0; b < a; b++) meat[a][b] = meat[b][a];
  // Map from Q coordinates to [intercept, β].
  const T = Array.from({ length: p + 1 }, () => new Array<number>(p + 1).fill(0));
  T[0][0] = 1 / Math.sqrt(n);
  for (let i = 0; i < p; i++)
    for (let k = i; k < p; k++) {
      T[i + 1][k + 1] = rinv[i][k];
      T[0][k + 1] -= shift[i] * rinv[i][k];
    }
  const TM = T.map((t) => meat.map((_, c) => t.reduce((s, x, k) => s + x * meat[k][c], 0)));
  return TM.map((tm) => T.map((t) => t.reduce((s, x, k) => s + x * tm[k], 0)));
}

/** x' A⁻¹ x for a symmetric positive definite A, by Cholesky. Null when A is singular. */
export function quadForm(A: number[][], x: number[]): number | null {
  const p = x.length;
  // Scale to correlations first so units don't matter.
  const d = A.map((r, i) => Math.sqrt(r[i]));
  if (d.some((v) => !(v > 0))) return null;
  const L = A.map(() => new Array<number>(p).fill(0));
  for (let i = 0; i < p; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j] / d[i] / d[j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s < 1e-12) return null;
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  const z: number[] = [];
  let total = 0;
  for (let i = 0; i < p; i++) {
    let s = x[i] / d[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * z[k];
    z.push(s / L[i][i]);
    total += z[i] * z[i];
  }
  return total;
}
