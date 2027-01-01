/** P(Z > z) for z ≥ 0, from the incomplete gamma function with shape ½. */
function tail(z: number): number {
  if (z > 38) return 0;
  const x = (z * z) / 2;
  if (x === 0) return 0.5;
  const front = Math.sqrt(x / Math.PI) * Math.exp(-x);
  if (x < 1.5) {
    let term = 2;
    let total = 2;
    for (let n = 1; n < 200 && term > total * 1e-17; n++) {
      term *= x / (n + 0.5);
      total += term;
    }
    return 0.5 * (1 - front * total);
  }
  let b = x + 0.5;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const a = -i * (i - 0.5);
    b += 2;
    d = 1 / (a * d + b);
    c = b + a / c;
    h *= d * c;
    if (Math.abs(d * c - 1) < 1e-16) break;
  }
  return 0.5 * front * h;
}

export const cdf = (z: number) => (z < 0 ? tail(-z) : 1 - tail(z));

/** The z at or above zero with P(Z ≤ z) = p, for p from ½ up. */
export function quantileZ(p: number): number {
  let lo = 0;
  let hi = 10;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (tail(mid) > 1 - p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
