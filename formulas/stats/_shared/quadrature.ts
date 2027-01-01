import { lgamma } from './dist';

/** Standard normal CDF by Hart’s algorithm 5666 (G. West, 2005), cheap enough for inner loops. */
export function phi(x: number): number {
  const z = Math.abs(x);
  let c = 0;
  if (z < 37) {
    const e = Math.exp((-z * z) / 2);
    if (z < 7.07106781186547) {
      let b = 3.52624965998911e-2 * z + 0.700383064443688;
      b = b * z + 6.37396220353165;
      b = b * z + 33.912866078383;
      b = b * z + 112.079291497871;
      b = b * z + 221.213596169931;
      b = b * z + 220.206867912376;
      c = e * b;
      b = 8.83883476483184e-2 * z + 1.75566716318264;
      b = b * z + 16.064177579207;
      b = b * z + 86.7807322029461;
      b = b * z + 296.564248779674;
      b = b * z + 637.333633378831;
      b = b * z + 793.826512519948;
      b = b * z + 440.413735824752;
      c /= b;
    } else {
      let b = z + 0.65;
      b = z + 4 / b;
      b = z + 3 / b;
      b = z + 2 / b;
      b = z + 1 / b;
      c = e / b / 2.506628274631;
    }
  }
  return x > 0 ? 1 - c : c;
}

// Eight-point Gauss–Legendre nodes and weights on [−1, 1].
const GX = [0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975363];
const GW = [0.362683783378362, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763];

/** Integral of g over [a, b] by Gauss–Legendre quadrature on equal panels. */
export function integrate(g: (x: number) => number, a: number, b: number, panels: number) {
  if (!(b > a)) return 0;
  const h = (b - a) / panels / 2;
  let total = 0;
  for (let p = 0; p < panels; p++) {
    const m = a + (2 * p + 1) * h;
    for (let i = 0; i < 4; i++) total += GW[i] * (g(m - h * GX[i]) + g(m + h * GX[i]));
  }
  return total * h;
}

/** The nodes and weights that `integrate` would use. */
export function gaussNodes(a: number, b: number, panels: number) {
  const h = (b - a) / panels / 2;
  const x: number[] = [];
  const w: number[] = [];
  for (let p = 0; p < panels; p++) {
    const m = a + (2 * p + 1) * h;
    for (let i = 0; i < 4; i++) {
      x.push(m - h * GX[i], m + h * GX[i]);
      w.push(GW[i] * h, GW[i] * h);
    }
  }
  return { x, w };
}

/** Density of s = √(χ²/df), with the range that holds essentially all of its mass. */
export function chiScale(df: number) {
  const k = df / 2;
  // ln f(s) = ln 2 + k ln k − ln Γ(k) + (df − 1) ln s − k s², regrouped to avoid cancellation.
  const c = Math.LN2 + (k * Math.log(k) - k - lgamma(k));
  const pdf = (s: number) => {
    if (s <= 0) return 0;
    const u = s - 1;
    const l = Math.abs(u) < 0.5 ? Math.log1p(u) : Math.log(s);
    return Math.exp(c - l + k * (2 * l - u * (u + 2)));
  };
  const sd = 1 / Math.sqrt(2 * df);
  const lo = df < 60 ? 0 : 1 - 9 * sd;
  const hi = 1 + 10 * sd + 12 / df;
  return { pdf, lo, hi, sd };
}
