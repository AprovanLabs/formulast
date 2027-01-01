import { abs, bgcd } from './num';

export function modPow(b: bigint, e: bigint, m: bigint): bigint {
  let r = 1n % m;
  b %= m;
  if (b < 0n) b += m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}

const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];

/** Miller–Rabin with the first twelve primes, deterministic below 3.3 × 10²⁴. */
export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of SMALL) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }
  let d = n - 1n;
  let s = 0;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s++;
  }
  for (const a of SMALL) {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let composite = true;
    for (let i = 1; i < s; i++) {
      x = (x * x) % n;
      if (x === n - 1n) {
        composite = false;
        break;
      }
    }
    if (composite) return false;
  }
  return true;
}

/** A nontrivial factor of composite n by Pollard's rho with Brent's cycle search, or null if the budget runs out. */
function rho(n: bigint, budget: { left: number }): bigint | null {
  for (let c = 1n; budget.left > 0; c++) {
    let y = 2n;
    let g = 1n;
    let r = 1;
    let q = 1n;
    let x = y;
    let ys = y;
    while (g === 1n) {
      x = y;
      for (let i = 0; i < r; i++) y = (y * y + c) % n;
      budget.left -= r;
      for (let k = 0; k < r && g === 1n; k += 64) {
        ys = y;
        const lim = Math.min(64, r - k);
        for (let i = 0; i < lim; i++) {
          y = (y * y + c) % n;
          q = (q * abs(x - y)) % n;
        }
        budget.left -= lim;
        g = bgcd(q, n);
        if (budget.left <= 0 && g === 1n) return null;
      }
      r *= 2;
    }
    if (g === n) {
      do {
        ys = (ys * ys + c) % n;
        g = bgcd(abs(x - ys), n);
      } while (g === 1n);
    }
    if (g !== n) return g;
  }
  return null;
}

/** Prime factors with exponents, smallest first, or null when factoring takes too long. */
export function factorize(n: bigint, steps = 150000): [bigint, number][] | null {
  const found = new Map<bigint, number>();
  const add = (p: bigint) => found.set(p, (found.get(p) ?? 0) + 1);
  for (let p = 2n; p < 200n && p * p <= n; p += p === 2n ? 1n : 2n)
    while (n % p === 0n) {
      add(p);
      n /= p;
    }
  const budget = { left: steps };
  const stack = n > 1n ? [n] : [];
  while (stack.length) {
    const m = stack.pop()!;
    if (isPrime(m)) {
      add(m);
      continue;
    }
    const d = rho(m, budget);
    if (d === null) return null;
    stack.push(d, m / d);
  }
  return [...found].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/** The smallest `limit` divisors of a number from its prime factors. */
export function divisorsOf(fs: [bigint, number][], limit = 200): bigint[] {
  let divs = [1n];
  for (const [p, e] of fs) {
    const next: bigint[] = [];
    let m = 1n;
    for (let i = 0; i <= e; i++, m *= p) for (const d of divs) next.push(d * m);
    divs = next.sort((a, b) => (a < b ? -1 : 1)).slice(0, limit);
  }
  return divs;
}
