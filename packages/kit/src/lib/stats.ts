import { clamp } from '../core/helpers';

// Probability distributions. Incomplete gamma and beta functions are evaluated
// with the standard power series and Lentz continued fractions.

const LANCZOS = [
  676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
const LN_SQRT_2PI = 0.9189385332046728;
const TINY = 1e-300;

/** ln Γ(x) for x > 0. */
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  if (x > 1e4) {
    const r = 1 / x;
    return (x - 0.5) * Math.log(x) - x + LN_SQRT_2PI + r / 12 - (r * r * r) / 360;
  }
  const z = x - 1;
  let a = 0.99999999999980993;
  for (let i = 0; i < 8; i++) a += LANCZOS[i] / (z + i + 1);
  const t = z + 7.5;
  return LN_SQRT_2PI + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

export const lchoose = (n: number, k: number) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);

const unit = (p: number) => clamp(p, 0, 1);

/** x ln(x/m) + m − x, without cancellation when x is near m (Loader's bd0). */
function deviance(x: number, m: number): number {
  if (Math.abs(x - m) >= 0.1 * (x + m)) return x * Math.log(x / m) + m - x;
  const v = (x - m) / (x + m);
  let s = (x - m) * v;
  let ej = 2 * x * v;
  const v2 = v * v;
  for (let j = 1; j < 1000; j++) {
    ej *= v2;
    const next = s + ej / (2 * j + 1);
    if (next === s) break;
    s = next;
  }
  return s;
}

/** ln(n!) − ((n + ½) ln n − n + ½ ln 2π), for n ≥ 15. */
function stirling(n: number): number {
  const r = 1 / n;
  const r2 = r * r;
  return r * (1 / 12 - r2 * (1 / 360 - r2 * (1 / 1260 - r2 / 1680)));
}

/** ln of mⁿ e⁻ᵐ / n!, accurate for large n. */
const poissonLog = (n: number, m: number) =>
  -stirling(n) - deviance(n, m) - LN_SQRT_2PI - 0.5 * Math.log(n);

/** Temme's expansion of the incomplete gamma function, for shapes too large to sum. */
function wideTails(a: number, x: number): [number, number] {
  const mu = (x - a) / a;
  const half = deviance(a, x) / a;
  const eta = (mu < 0 ? -1 : 1) * Math.sqrt(2 * half);
  let c0: number;
  let c1: number;
  if (Math.abs(mu) < 1e-3) {
    c0 = -1 / 3 + eta * (1 / 12 - eta * (2 / 135 - eta / 864));
    c1 = -1 / 540 - eta / 288;
  } else {
    c0 = 1 / mu - 1 / eta;
    c1 = 1 / (eta * eta * eta) - (1 + mu + (mu * mu) / 12) / (mu * mu * mu);
  }
  const z = eta * Math.sqrt(a);
  const fix = Math.exp(-a * half - LN_SQRT_2PI - 0.5 * Math.log(a)) * (c0 + c1 / a);
  if (z >= 0) {
    const q = unit(normSf(z) + fix);
    return [1 - q, q];
  }
  const p = unit(normSf(-z) - fix);
  return [p, 1 - p];
}

/** Regularized incomplete gamma: [lower P(a, x), upper Q(a, x)]. */
export function gammaTails(a: number, x: number): [number, number] {
  if (x <= 0) return [0, 1];
  if (x === Infinity) return [1, 0];
  if (a > 1e5) return wideTails(a, x);
  // Large terms cancel in the direct form, which costs digits at big shapes.
  const front = Math.exp(
    a > 100 ? poissonLog(a, x) + Math.log(a) : a * Math.log(x) - x - lgamma(a),
  );
  if (x < a + 1) {
    let term = 1 / a;
    let total = term;
    for (let n = 1; n < 20000; n++) {
      term *= x / (a + n);
      total += term;
      if (term < total * 1e-16) break;
    }
    const p = unit(total * front);
    return [p, 1 - p];
  }
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 20000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const step = d * c;
    h *= step;
    if (Math.abs(step - 1) < 1e-15) break;
  }
  const q = unit(front * h);
  return [1 - q, q];
}

function betaFraction(a: number, b: number, x: number): number {
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 20000; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const step = d * c;
    h *= step;
    if (Math.abs(step - 1) < 1e-15) break;
  }
  return h;
}

/** Regularized incomplete beta: [I_x(a, b), 1 − I_x(a, b)]. `y` is 1 − x, kept separately for precision. */
export function betaTails(a: number, b: number, x: number, y = 1 - x): [number, number] {
  if (x <= 0) return [0, 1];
  if (y <= 0) return [1, 0];
  const lx = x > 0.5 ? Math.log1p(-y) : Math.log(x);
  const ly = y > 0.5 ? Math.log1p(-x) : Math.log(y);
  const front = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * lx + b * ly);
  if (x < (a + 1) / (a + b + 2)) {
    const p = unit((front * betaFraction(a, b, x)) / a);
    return [p, 1 - p];
  }
  const q = unit((front * betaFraction(b, a, y)) / b);
  return [1 - q, q];
}

// Normal

export const normPdf = (z: number) => Math.exp(-0.5 * z * z - LN_SQRT_2PI);

/** P(Z > z). */
export function normSf(z: number): number {
  if (z < 0) return 1 - normSf(-z);
  if (z > 39) return 0;
  return 0.5 * gammaTails(0.5, (z * z) / 2)[1];
}
export const normCdf = (z: number) => normSf(-z);

/** P(lo < Z < hi) without cancellation in either tail. */
export const normBetween = (lo: number, hi: number) =>
  lo >= 0 ? normSf(lo) - normSf(hi) : normCdf(hi) - normCdf(lo);

/** The z with P(Z > z) = q, for q in (0, 0.5]. */
function upperZ(q: number): number {
  // Acklam's rational approximation, refined by Halley steps.
  let z: number;
  if (q < 0.02425) {
    const t = Math.sqrt(-2 * Math.log(q));
    z = -(
      (((((-7.784894002430293e-3 * t - 3.223964580411365e-1) * t - 2.400758277161838) * t -
        2.549732539343734) *
        t +
        4.374664141464968) *
        t +
        2.938163982698783) /
      ((((7.784695709041462e-3 * t + 3.224671290700398e-1) * t + 2.445134137142996) * t +
        3.754408661907416) *
        t +
        1)
    );
  } else {
    const t = 0.5 - q;
    const r = t * t;
    z =
      ((((((-3.969683028665376e1 * r + 2.209460984245205e2) * r - 2.759285104469687e2) * r +
        1.38357751867269e2) *
        r -
        3.066479806614716e1) *
        r +
        2.506628277459239) *
        t) /
      (((((-5.447609879822406e1 * r + 1.615858368580409e2) * r - 1.556989798598866e2) * r +
        6.680131188771972e1) *
        r -
        1.328068155288572e1) *
        r +
        1);
  }
  for (let i = 0; i < 3; i++) {
    const pdf = normPdf(z);
    if (pdf === 0) break;
    const u = (normSf(z) - q) / pdf;
    z += u / (1 - (z * u) / 2);
  }
  return z;
}

/** Inverse of normCdf for 0 < p < 1. */
export const normInv = (p: number) => (p > 0.5 ? upperZ(1 - p) : -upperZ(p));
/** Inverse of normSf for 0 < q < 1. */
export const normIsf = (q: number) => (q > 0.5 ? -upperZ(1 - q) : upperZ(q));

// Student t

/** P(T > t). */
export function tSf(t: number, df: number): number {
  if (t < 0) return 1 - tSf(-t, df);
  if (t === 0) return 0.5;
  const t2 = t * t;
  if (t2 === Infinity) return 0;
  const s = df + t2;
  return 0.5 * betaTails(df / 2, 0.5, df / s, t2 / s)[0];
}

/** Finds x in [lo, hi] where the falling function g(x) crosses target, bisecting on a log scale. */
function invertFalling(g: (x: number) => number, target: number, guess: number): number {
  let lo = 0;
  let hi = Math.max(guess, 1e-8);
  for (let i = 0; i < 200 && g(hi) > target; i++) {
    lo = hi;
    hi *= 4;
  }
  // Bisect geometrically while the bracket is wide, then arithmetically.
  for (let i = 0; i < 200; i++) {
    const mid = lo > 0 && hi > 2 * lo ? Math.sqrt(lo * hi) : (lo + hi) / 2;
    if (mid <= lo || mid >= hi || hi - lo <= 1e-13 * hi) break;
    if (g(mid) > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The t with P(T > t) = q, for 0 < q < 1. */
export function tIsf(q: number, df: number): number {
  if (q === 0.5) return 0;
  if (q > 0.5) return -tIsf(1 - q, df);
  return invertFalling((t) => tSf(t, df), q, normIsf(q));
}

// Chi-square and F

export const chi2Sf = (x: number, df: number) => gammaTails(df / 2, x / 2)[1];
export const chi2Isf = (q: number, df: number) =>
  invertFalling((x) => chi2Sf(x, df), q, df + 2 * Math.sqrt(2 * df));

export function fSf(x: number, d1: number, d2: number): number {
  if (x <= 0) return 1;
  if (x === Infinity) return 0;
  const s = d1 * x + d2;
  return betaTails(d2 / 2, d1 / 2, d2 / s, (d1 * x) / s)[0];
}
export const fIsf = (q: number, d1: number, d2: number) =>
  invertFalling((x) => fSf(x, d1, d2), q, 2);

// Discrete

export function binomPmf(k: number, n: number, p: number): number {
  if (k < 0 || k > n) return 0;
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  return unit(Math.exp(lchoose(n, k) + k * Math.log(p) + (n - k) * Math.log1p(-p)));
}
/** [P(X ≤ k), P(X > k)]. */
export function binomTails(k: number, n: number, p: number): [number, number] {
  if (k < 0) return [0, 1];
  if (k >= n) return [1, 0];
  if (p === 0) return [1, 0];
  if (p === 1) return [0, 1];
  const [above, below] = betaTails(k + 1, n - k, p);
  return [below, above];
}

export const poissonPmf = (k: number, mean: number) =>
  k < 0
    ? 0
    : unit(
        Math.exp(
          k > 100 && mean > 0 ? poissonLog(k, mean) : k * Math.log(mean) - mean - lgamma(k + 1),
        ),
      );
/** [P(X ≤ k), P(X > k)]. */
export function poissonTails(k: number, mean: number): [number, number] {
  if (k < 0) return [0, 1];
  const [above, below] = gammaTails(k + 1, mean);
  return [below, above];
}

/** Smallest whole k in [lo, hi] with cdf(k) ≥ p. */
export function discreteQuantile(
  cdf: (k: number) => number,
  p: number,
  lo: number,
  hi: number,
): number {
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (cdf(mid) >= p) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

export const tCdf = (t: number, df: number) => tSf(-t, df);
export const tInv = (p: number, df: number) => -tIsf(p, df);
export const chi2Cdf = (x: number, df: number) => gammaTails(df / 2, x / 2)[0];
export const chi2Inv = (p: number, df: number) => chi2Isf(1 - p, df);
export const fCdf = (x: number, d1: number, d2: number) => 1 - fSf(x, d1, d2);
export const fInv = (p: number, d1: number, d2: number) => fIsf(1 - p, d1, d2);
