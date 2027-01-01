import { chiScale, gaussNodes, phi } from '../_shared/quadrature';

const STEP = 0.1;
const WMAX = 14;
const M = Math.round(WMAX / STEP);

/** Survival function of the range of k standard normals, tabulated once. */
function rangeTable(k: number): Float64Array {
  const h = 0.25;
  const zs: number[] = [];
  const wt: number[] = [];
  const A: number[] = [];
  for (let z = -8; z <= 8; z += h) {
    zs.push(z);
    const a = phi(-z);
    A.push(a);
    wt.push((k * h * Math.exp((-z * z) / 2) * a ** (k - 1)) / Math.sqrt(2 * Math.PI));
  }
  // Upper normal tail on the same lattice: every z + w lands on a multiple of 0.05.
  const tail: number[] = [];
  for (let i = 0; i <= (16 + WMAX) * 20 + 1; i++) tail.push(phi(8 - i / 20));
  const S = new Float64Array(M + 1);
  S[0] = 1;
  for (let j = 1; j <= M; j++) {
    let t = 0;
    for (let i = 0; i < zs.length; i++) {
      if (wt[i] < 1e-18) continue;
      const r = tail[i * 5 + j * 2] / A[i];
      t += wt[i] * (r >= 1 ? 1 : -Math.expm1((k - 1) * Math.log1p(-r)));
    }
    S[j] = Math.min(1, t);
  }
  return S;
}

/** Cubic Hermite interpolation in log S. */
function lookup(S: Float64Array, L: Float64Array, w: number): number {
  if (w <= 0) return 1;
  if (w >= WMAX) return 0;
  const x = w / STEP;
  const j = Math.floor(x);
  const t = x - j;
  if (j < 2) return S[j] + (S[j + 1] - S[j]) * t;
  const y0 = L[j];
  const y1 = L[j + 1];
  const m0 = (y1 - L[j - 1]) / 2;
  const m1 = j + 2 <= M ? (L[j + 2] - y0) / 2 : y1 - y0;
  const t2 = t * t;
  const t3 = t2 * t;
  return Math.exp(
    (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1,
  );
}

/** Upper tail of the studentized range for k means and df error degrees of freedom. */
export function studentizedRange(k: number, df: number) {
  const S = rangeTable(k);
  const L = S.map((v) => Math.log(Math.max(v, 1e-300)));
  const { pdf, lo, hi } = chiScale(df);
  const top = Math.min(hi, 1 + 8 / Math.sqrt(df));
  const panels = df < 10 ? 10 : 6;
  const fixed = gaussNodes(lo, top, panels);
  const fw = fixed.x.map((s, i) => fixed.w[i] * pdf(s));
  return (q: number) => {
    if (q <= 0) return 1;
    let t = 0;
    if (q * top <= WMAX) {
      for (let n = 0; n < fw.length; n++) t += fw[n] * lookup(S, L, q * fixed.x[n]);
    } else {
      const end = WMAX / q;
      if (end > lo) {
        const g = gaussNodes(lo, end, panels);
        for (let n = 0; n < g.x.length; n++) t += g.w[n] * pdf(g.x[n]) * lookup(S, L, q * g.x[n]);
      }
    }
    return Math.min(1, Math.max(0, t));
  };
}
