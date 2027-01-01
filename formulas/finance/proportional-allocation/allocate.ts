export type Method = 'remainder' | 'webster' | 'jefferson' | 'largest';

/** A number as an exact integer count of 10^-places. */
export function decimal(x: number): { n: bigint; places: number } {
  const [mant, e] = String(Math.abs(x)).split('e');
  const [whole, frac = ''] = mant.split('.');
  let digits = whole + frac;
  let places = frac.length - Number(e ?? 0);
  if (places < 0) {
    digits += '0'.repeat(-places);
    places = 0;
  }
  const n = BigInt(digits);
  return { n: x < 0 ? -n : n, places };
}

export const pow10 = (k: number) => BigInt(`1${'0'.repeat(k)}`);

export function scaled(xs: number[]): bigint[] {
  const ds = xs.map(decimal);
  const places = ds.reduce((m, d) => Math.max(m, d.places), 0);
  return ds.map((d) => d.n * pow10(places - d.places));
}

const floorDiv = (a: bigint, b: bigint) => {
  const q = a / b;
  return a % b !== 0n && a < 0n ? q - 1n : q;
};

const total = (xs: bigint[]) => xs.reduce((t, x) => t + x, 0n);

function remainder(units: bigint, w: bigint[], W: bigint): bigint[] {
  const parts: bigint[] = [];
  const rest: bigint[] = [];
  for (const x of w) {
    const num = units * x;
    const q = floorDiv(num, W);
    parts.push(q);
    rest.push(num - q * W);
  }
  let left = Number(units - total(parts));
  const order = w
    .map((_, i) => i)
    .sort((a, b) => (rest[a] === rest[b] ? a - b : rest[a] > rest[b] ? -1 : 1));
  for (let k = 0; left > 0; k++, left--) parts[order[k]] += 1n;
  return parts;
}

const abs = (x: bigint) => (x < 0n ? -x : x);

/** Rounds each share to nearest, halves away from zero, and puts the difference on the largest weight. */
function largest(units: bigint, w: bigint[], W: bigint): bigint[] {
  const parts = w.map((x) => {
    const q = (2n * units * abs(x) + W) / (2n * W);
    return x < 0n ? -q : q;
  });
  let top = 0;
  for (let i = 1; i < w.length; i++) if (abs(w[i]) > abs(w[top])) top = i;
  parts[top] += units - total(parts);
  return parts;
}

/**
 * Highest averages. The k-th unit of share i has priority w[i] / div(k).
 * Finds the cutoff priority by bisection, then hands out what is left in priority order.
 */
function divisor(units: bigint, w: bigint[], W: bigint, odd: boolean): bigint[] {
  const div = (k: bigint) => (odd ? 2n * k - 1n : k);
  const idx = w.map((_, i) => i).filter((i) => w[i] > 0n);
  // a beats b when a's priority is higher; ties go to the earlier share.
  const beats = (a: number, ka: bigint, b: number, kb: bigint) => {
    const l = w[a] * div(kb);
    const r = w[b] * div(ka);
    return l === r ? a < b : l > r;
  };

  // Count of units for share i whose priority is at least num/den.
  const count = (i: number, num: bigint, den: bigint) => {
    const m = (w[i] * den) / num; // largest divisor allowed
    return odd ? (m + 1n) / 2n : m;
  };

  // Bisect the threshold W*G/t. Share i gets about w[i]*t/(W*G) units, so t stays below guess + slack.
  const G = 1024n;
  const guess = (odd ? 2n * units : units) * G;
  const slack = BigInt(2 * idx.length + 2) * G;
  const sumAt = (t: bigint) => {
    let s = 0n;
    for (const i of idx) s += count(i, W * G, t);
    return s;
  };
  let lo = guess > slack ? guess - slack : 0n;
  let hi = guess + slack;
  while (hi - lo > 1n) {
    const mid = (lo + hi) / 2n;
    if (sumAt(mid) <= units) lo = mid;
    else hi = mid;
  }
  const parts = w.map((x, i) => (x > 0n ? count(i, W * G, lo) : 0n));
  let left = units - total(parts);
  // Neighboring thresholds differ by under one unit, so each share gains at most one.
  const order = idx
    .slice()
    .sort((a, b) => (a === b ? 0 : beats(a, parts[a] + 1n, b, parts[b] + 1n) ? -1 : 1));
  for (let k = 0; left > 0n; k++, left--) parts[order[k]] += 1n;
  return parts;
}

/** Splits `units` (>= 0) by weights whose sum is positive. */
export function split(units: bigint, w: bigint[], method: Method): bigint[] {
  const W = total(w);
  if (units === 0n) return w.map(() => 0n);
  if (method === 'remainder') return remainder(units, w, W);
  if (method === 'largest') return largest(units, w, W);
  return divisor(units, w, W, method === 'webster');
}
