import { check, clamp } from 'formulast';

/** A value that only one branch of the form asks for. */
export function need<T>(v: T | null, label: string, field: string): T {
  check(v !== null, `Enter ${label}.`, field);
  return v;
}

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

const unit = (p: number) => clamp(p, 0, 1);

/** Regularized incomplete gamma: [lower P(a, x), upper Q(a, x)]. */
export function gammaTails(a: number, x: number): [number, number] {
  if (x <= 0) return [0, 1];
  if (x === Infinity) return [1, 0];
  const front = Math.exp(a * Math.log(x) - x - lgamma(a));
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

/** Upper tail of the chi-square distribution with one degree of freedom. */
export const chi2Sf1 = (x: number) => gammaTails(0.5, x / 2)[1];

/** Two-sided critical values of the normal distribution. */
export const Z = { c90: 1.6448536269514722, c95: 1.959963984540054, c99: 2.5758293035489004 };

export const openstax = (section: string, slug: string) => ({
  title: `OpenStax Biology 2e, ${section}`,
  url: `https://openstax.org/books/biology-2e/pages/${slug}`,
});
