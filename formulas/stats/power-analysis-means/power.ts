import { gammaTails, normIsf, tSf } from '../_shared/dist';
import { invertRising, unit } from '../_shared/inference';
import { chiScale, integrate, phi } from '../_shared/quadrature';

/** Upper critical t for tail area q ≤ 0.5. */
export function criticalT(q: number, df: number): number {
  const z = normIsf(q);
  if (df > 1e7) return z;
  let hi = z * 1.5 + 1;
  while (tSf(hi, df) > q) hi *= 4;
  // Work in logs so the curve is close to straight.
  const target = Math.log(q);
  return invertRising(
    (t) => -Math.log(Math.max(tSf(t, df), 1e-300)),
    -target,
    z * 0.999,
    hi,
    1e-11,
  );
}

/** P(T > c) for the noncentral t with noncentrality d, c > 0. */
export function nctSf(c: number, df: number, d: number): number {
  if (df > 1e6) return phi(d - c);
  const { pdf, lo, hi, sd } = chiScale(df);
  // Φ(d − c s) is 1 below a and 0 above b.
  const a = Math.max(lo, (d - 8.5) / c);
  const b = Math.min(hi, (d + 8.5) / c);
  let total = 0;
  if (a > lo) total = a >= hi ? 1 : gammaTails(df / 2, (df * a * a) / 2)[0];
  if (b > a) {
    const width = Math.min(sd * 2.5, 3 / c);
    const panels = Math.min(24, Math.max(3, Math.ceil((b - a) / width)));
    total += integrate((s) => pdf(s) * phi(d - c * s), a, b, panels);
  }
  return unit(total);
}

/** Power of a t test with noncentrality d ≥ 0. */
export function tPower(c: number, df: number, d: number, two: boolean): number {
  const p = nctSf(c, df, d);
  return two && d < 8 ? unit(p + nctSf(c, df, -d)) : p;
}
