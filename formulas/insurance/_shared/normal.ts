/** Standard normal density. */
export const density = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

/** Standard normal CDF, by the series and continued fraction for the incomplete gamma. */
export function cdf(z: number): number {
  const x = (z * z) / 2;
  if (x > 700) return z > 0 ? 1 : 0;
  const front = Math.exp(-x + 0.5 * Math.log(x || 1)) / Math.sqrt(Math.PI);
  if (x === 0) return 0.5;
  if (x < 1.5) {
    let term = 2;
    let s = 2;
    for (let n = 1; n < 100; n++) {
      term *= x / (0.5 + n);
      s += term;
      if (term < s * 1e-17) break;
    }
    const inside = front * s;
    return z > 0 ? 0.5 + inside / 2 : 0.5 - inside / 2;
  }
  // Lentz's continued fraction for the upper tail.
  let b = x + 0.5;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let n = 1; n < 300; n++) {
    const an = -n * (n - 0.5);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  const tail = (front * h) / 2;
  return z > 0 ? 1 - tail : tail;
}

/** Inverse standard normal CDF for p in (0, 1). */
export function zOf(p: number): number {
  if (p === 0.5) return 0;
  if (p > 0.5) return -zOf(1 - p);
  let lo = -40;
  let hi = 0;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (cdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Faster standard normal CDF, accurate to about 1e-7 (Abramowitz and Stegun 26.2.17). */
export function quickCdf(z: number): number {
  const x = Math.abs(z);
  if (x > 9) return z > 0 ? 1 : 0;
  const t = 1 / (1 + 0.2316419 * x);
  const tail =
    density(x) *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}
