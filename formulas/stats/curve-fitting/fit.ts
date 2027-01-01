import { mean } from 'formulast';

export type Kind = 'linear' | 'polynomial' | 'exponential' | 'logarithmic' | 'power';

export interface Fit {
  kind: Kind;
  degree: number;
  /** Coefficients in the order the equation names them. May overflow when x lies far out. */
  coef: number[];
  at: (x: number) => number;
  /** Leverage of a point at x: the variance of the fitted mean in units of σ². */
  lever: (x: number) => number;
  /** Whether the search settled on an interior minimum. */
  settled: boolean;
  /**
   * The same curve measured from x = c, for when raw coefficients lose precision:
   * (x − c) for polynomials and exponential growth, x / c for the others.
   */
  centered: { c: number; coef: number[] };
}

/** Householder QR of a column-major design. Returns null when a column is dependent. */
function qr(cols: number[][]) {
  const p = cols.length;
  const n = cols[0].length;
  const a = cols.map((c) => c.slice());
  const norms = a.map((c) => Math.sqrt(c.reduce((t, v) => t + v * v, 0)));
  const v: number[][] = [];
  for (let j = 0; j < p; j++) {
    let s = 0;
    for (let i = j; i < n; i++) s += a[j][i] * a[j][i];
    s = Math.sqrt(s);
    if (!(s > 1e-10 * norms[j])) return null;
    const alpha = a[j][j] > 0 ? -s : s;
    const w = a[j].slice(j);
    w[0] -= alpha;
    const wn = Math.sqrt(w.reduce((t, e) => t + e * e, 0));
    for (let i = 0; i < w.length; i++) w[i] /= wn;
    v.push(w);
    for (let k = j; k < p; k++) reflect(a[k], w, j);
  }
  return { r: a, v };
}

function reflect(col: number[], w: number[], j: number) {
  let d = 0;
  for (let i = 0; i < w.length; i++) d += w[i] * col[j + i];
  d *= 2;
  for (let i = 0; i < w.length; i++) col[j + i] -= d * w[i];
}

function solveQr({ r, v }: { r: number[][]; v: number[][] }, y: number[]) {
  const p = r.length;
  const b = y.slice();
  for (let j = 0; j < p; j++) reflect(b, v[j], j);
  const out = b.slice(0, p);
  for (let i = p - 1; i >= 0; i--) {
    for (let k = i + 1; k < p; k++) out[i] -= r[k][i] * out[k];
    out[i] /= r[i][i];
  }
  return out;
}

/** ‖R⁻ᵀ f‖² = fᵀ (XᵀX)⁻¹ f. */
function leverage(r: number[][], f: number[]) {
  const z: number[] = [];
  let h = 0;
  for (let i = 0; i < r.length; i++) {
    let s = f[i];
    for (let k = 0; k < i; k++) s -= r[i][k] * z[k];
    z.push(s / r[i][i]);
    h += z[i] * z[i];
  }
  return h;
}

const horner = (c: number[], u: number) => {
  let s = 0;
  for (let i = c.length - 1; i >= 0; i--) s = s * u + c[i];
  return s;
};

/** Coefficients of Σ b_j ((x − c)/s)^j in powers of x. */
function expand(b: number[], c: number, s: number) {
  let out = [b[b.length - 1]];
  for (let j = b.length - 2; j >= 0; j--) {
    const next = new Array<number>(out.length + 1).fill(0);
    for (let i = 0; i < out.length; i++) {
      next[i + 1] += out[i] / s;
      next[i] -= (out[i] * c) / s;
    }
    next[0] += b[j];
    out = next;
  }
  return out;
}

export function fitPolynomial(xs: number[], ys: number[], degree: number): Fit | null {
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  // Rounded, since the written equation may measure from here.
  const c = Number(((lo + hi) / 2).toPrecision(12));
  const s = (hi - lo) / 2;
  const basis = (x: number) => {
    const u = (x - c) / s;
    const f = [1];
    for (let j = 1; j <= degree; j++) f.push(f[j - 1] * u);
    return f;
  };
  const rows = xs.map(basis);
  const q = qr(rows[0].map((_, j) => rows.map((r) => r[j])));
  if (!q) return null;
  const b = solveQr(q, ys);
  return {
    kind: degree === 1 ? 'linear' : 'polynomial',
    degree,
    coef: expand(b, c, s),
    at: (x) => horner(b, (x - c) / s),
    lever: (x) => leverage(q.r, basis(x)),
    settled: true,
    centered: { c, coef: b.map((v, j) => v / s ** j) },
  };
}

export function fitLogarithmic(xs: number[], ys: number[]): Fit | null {
  const t = xs.map(Math.log);
  const m = mean(t);
  const q = qr([t.map(() => 1), t.map((v) => v - m)]);
  if (!q) return null;
  const [a0, b] = solveQr(q, ys);
  const c = Math.min(...xs);
  return {
    kind: 'logarithmic',
    degree: 0,
    coef: [a0 - b * m, b],
    at: (x) => a0 + b * (Math.log(x) - m),
    lever: (x) => leverage(q.r, [1, Math.log(x) - m]),
    settled: true,
    centered: { c, coef: [a0 + b * (Math.log(c) - m), b] },
  };
}

/** Widest growth searched, in natural-log units across half the span of the data. */
const STEEPEST = 30;

/**
 * Least squares for y = a·e^(b·t) on the original scale of y. For any b the best a has a
 * closed form, so only b is searched: a grid finds the basin and safeguarded Gauss–Newton
 * steps on the reduced problem finish it.
 */
export function fitGrowth(kind: 'exponential' | 'power', xs: number[], ys: number[]): Fit | null {
  const n = xs.length;
  const tr = kind === 'power' ? Math.log : (x: number) => x;
  const t = xs.map(tr);
  const lo = Math.min(...t);
  const hi = Math.max(...t);
  const t0 = (lo + hi) / 2;
  const s = (hi - lo) / 2;
  const u = t.map((v) => (v - t0) / s);
  const g = new Float64Array(n);

  // Fills g and returns the best amplitude and the moments needed for a step.
  const profile = (c: number) => {
    let gg = 0;
    let yg = 0;
    let ugg = 0;
    for (let i = 0; i < n; i++) {
      const e = Math.exp(c * u[i]);
      g[i] = e;
      gg += e * e;
      yg += ys[i] * e;
      ugg += u[i] * e * e;
    }
    return { amp: yg / gg, gain: (yg * yg) / gg, mid: ugg / gg };
  };
  const gain = (c: number) => profile(c).gain;

  const grid = n > 150 ? 30 : 48;
  const step = (2 * STEEPEST) / grid;
  const scores: number[] = [];
  // Stepping along the grid multiplies each shape value by a fixed factor.
  const ratio = u.map((v) => Math.exp(step * v));
  for (let j = 0; j < n; j++) g[j] = Math.exp(-STEEPEST * u[j]);
  for (let i = 0; i <= grid; i++) {
    let gg = 0;
    let yg = 0;
    for (let j = 0; j < n; j++) {
      const e = g[j];
      gg += e * e;
      yg += ys[j] * e;
      g[j] = e * ratio[j];
    }
    scores.push((yg * yg) / gg);
  }
  let top = 0;
  for (let i = 1; i <= grid; i++) if (scores[i] > scores[top]) top = i;

  const refine = (k: number) => {
    let a = -STEEPEST + Math.max(0, k - 1) * step;
    let b = -STEEPEST + Math.min(grid, k + 1) * step;
    let c = -STEEPEST + k * step;
    // A short golden-section search narrows the bracket before Newton steps.
    const phi = (Math.sqrt(5) - 1) / 2;
    let [c1, c2] = [b - phi * (b - a), a + phi * (b - a)];
    let [f1, f2] = [gain(c1), gain(c2)];
    for (let i = 0; i < 8; i++) {
      if (f1 > f2) {
        [b, c2, f2] = [c2, c1, f1];
        c1 = b - phi * (b - a);
        f1 = gain(c1);
      } else {
        [a, c1, f1] = [c1, c2, f2];
        c2 = a + phi * (b - a);
        f2 = gain(c2);
      }
    }
    if (Math.max(f1, f2) > scores[k]) c = f1 > f2 ? c1 : c2;
    let settled = false;
    let prevC = Number.NaN;
    let prevNum = 0;
    for (let i = 0; i < 50; i++) {
      const { amp, mid } = profile(c);
      let num = 0;
      let den = 0;
      for (let j = 0; j < n; j++) {
        const d = amp * (u[j] - mid) * g[j];
        num += (ys[j] - amp * g[j]) * d;
        den += d * d;
      }
      // The secant slope of the gradient speeds up convergence on noisy data.
      const slope = (prevNum - num) / (c - prevC);
      const dc = num / (slope > 0.05 * den && slope < 20 * den ? slope : den);
      if (!Number.isFinite(dc)) break;
      const tol = Math.max(1, Math.abs(c));
      if (Math.abs(dc) < 1e-12 * tol) {
        c += dc;
        settled = true;
        break;
      }
      prevC = c;
      prevNum = num;
      c = Math.max(-STEEPEST, Math.min(STEEPEST, c + Math.max(-step, Math.min(step, dc))));
      if (Math.abs(c) >= STEEPEST) break;
      if (Math.abs(dc) < 1e-8 * tol) settled = true;
    }
    return { c, settled, gain: gain(c) };
  };

  // Refine the best basin and any other clear peak.
  const peaks = [top];
  for (let i = 1; i < grid; i++)
    if (i !== top && scores[i] > scores[i - 1] && scores[i] >= scores[i + 1]) peaks.push(i);
  peaks.sort((i, j) => scores[j] - scores[i]);
  let best = refine(peaks[0]);
  for (const k of peaks.slice(1, n > 200 ? 2 : 3)) {
    const other = refine(k);
    if (other.gain > best.gain) best = other;
  }

  const { c } = best;
  const { amp, mid } = profile(c);
  const b = c / s;
  const a = amp * Math.exp(-b * t0);
  if (!(amp > 0) || !Number.isFinite(amp) || !Number.isFinite(b)) return null;
  const q = qr([Array.from(g), Array.from(g, (e, i) => e * (u[i] - mid))]);
  if (!q) return null;
  const shape = (x: number) => Math.exp(c * ((tr(x) - t0) / s));
  return {
    kind,
    degree: 0,
    coef: [a, b],
    at: (x) => amp * shape(x),
    lever: (x) => leverage(q.r, [shape(x), shape(x) * ((tr(x) - t0) / s - mid)]),
    settled: best.settled && Math.abs(c) < STEEPEST,
    centered: { c: Math.min(...xs), coef: [amp * Math.exp(-c), b] },
  };
}
