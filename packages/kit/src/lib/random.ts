// Repeatable draws from a seed, usually the value of an `f.seed` input.
import { seeded } from '../core/helpers';

export interface Random {
  /** In [0, 1). */
  next(): number;
  uniform(lo: number, hi: number): number;
  /** A whole number from `lo` to `hi`, both included. */
  int(lo: number, hi: number): number;
  chance(p: number): boolean;
  normal(mean?: number, sd?: number): number;
  /** Lognormal with the given mean and deviation of the logarithm. */
  lognormal(mu?: number, sigma?: number): number;
  triangular(lo: number, mode: number, hi: number): number;
  exponential(mean?: number): number;
  pick<T>(xs: readonly T[]): T;
  /** A shuffled copy. */
  shuffle<T>(xs: readonly T[]): T[];
  /** `n` distinct items in random order. */
  sample<T>(xs: readonly T[], n: number): T[];
  /** An index chosen in proportion to its weight. */
  weighted(weights: readonly number[]): number;
}

export function random(seed: number): Random {
  const next = seeded(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const normal = (mean = 0, sd = 1) =>
    mean + sd * Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const shuffle = <T>(xs: readonly T[]) => {
    const a = xs.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = int(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return {
    next,
    uniform: (lo, hi) => lo + (hi - lo) * next(),
    int,
    chance: (p) => next() < p,
    normal,
    lognormal: (mu = 0, sigma = 1) => Math.exp(normal(mu, sigma)),
    triangular(lo, mode, hi) {
      const u = next();
      const w = hi - lo;
      if (w === 0) return lo;
      return u < (mode - lo) / w
        ? lo + Math.sqrt(u * w * (mode - lo))
        : hi - Math.sqrt((1 - u) * w * (hi - mode));
    },
    exponential: (mean = 1) => -mean * Math.log(1 - next()),
    pick: (xs) => xs[int(0, xs.length - 1)],
    shuffle,
    sample: (xs, n) => shuffle(xs).slice(0, n),
    weighted(weights) {
      let total = 0;
      for (const w of weights) total += w;
      let r = next() * total;
      let last = 0;
      for (let i = 0; i < weights.length; i++) {
        if (weights[i] <= 0) continue;
        last = i;
        r -= weights[i];
        if (r < 0) return i;
      }
      return last;
    },
  };
}
