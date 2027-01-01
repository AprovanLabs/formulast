import { refuse } from './formula';

/** Rounds half away from zero to `places` decimals. */
export function round(x: number, places = 0): number {
  const k = 10 ** places;
  const scaled = Math.abs(x) * k;
  if (scaled > 1e15) return x;
  const r = (Math.sign(x) * Math.round(scaled * (1 + 4 * Number.EPSILON))) / k;
  return r === 0 ? 0 : r;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function sum(xs: readonly number[]): number {
  let t = 0;
  for (const x of xs) t += x;
  return t;
}

export const mean = (xs: readonly number[]) => sum(xs) / xs.length;

/** Sample variance, or population variance with `population`. */
export function variance(xs: readonly number[], population = false): number {
  const m = mean(xs);
  let t = 0;
  for (const x of xs) t += (x - m) * (x - m);
  return t / (xs.length - (population ? 0 : 1));
}

export const stdev = (xs: readonly number[], population = false) =>
  Math.sqrt(variance(xs, population));

/** Linear interpolation between closest ranks. `p` runs from 0 to 1. */
export function quantile(xs: readonly number[], p: number): number {
  const s = xs.slice().sort((a, b) => a - b);
  const at = (s.length - 1) * p;
  const i = Math.floor(at);
  return i + 1 < s.length ? s[i] + (s[i + 1] - s[i]) * (at - i) : s[i];
}

export const median = (xs: readonly number[]) => quantile(xs, 0.5);

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}
export const lcm = (a: number, b: number) => (a && b ? Math.abs((a / gcd(a, b)) * b) : 0);

export const radians = (deg: number) => (deg * Math.PI) / 180;
export const degrees = (rad: number) => (rad * 180) / Math.PI;

/** Finds where `fn` crosses zero between `lo` and `hi`, or returns null. */
export function solve(fn: (x: number) => number, lo: number, hi: number): number | null {
  let a = fn(lo);
  const b = fn(hi);
  if (a === 0) return lo;
  if (b === 0) return hi;
  if (!(a * b < 0)) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    const m = fn(mid);
    if (m === 0) return mid;
    if (m * a < 0) hi = mid;
    else {
      lo = mid;
      a = m;
    }
  }
  return (lo + hi) / 2;
}

/** Repeatable random numbers in [0, 1) from a whole-number seed. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` evenly spaced numbers from `from` to `to`, both included. */
export const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count }, (_, i) =>
    i === count - 1 ? to : from + ((to - from) * i) / (count - 1),
  );

/** Refuses unless `ok` holds. */
export function check(ok: unknown, message: string, field?: string): asserts ok {
  if (!ok) refuse(message, field);
}

/** "1 day", "3 days". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
