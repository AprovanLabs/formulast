import { refuse } from 'formulast';

export const MAX_DIGITS = 1000;
const LIMIT = 10n ** BigInt(MAX_DIGITS);
export const APPROX_DIGITS = 60;

export const fail = (m: string): never => refuse(m, 'expression');

export interface Q {
  n: bigint;
  d: bigint;
  /** True when the value derives from an inexact square root. */
  approx?: boolean;
}

export const babs = (a: bigint) => (a < 0n ? -a : a);

// Work spent in the current evaluation; `startWork` resets it.
let spent = 0;
export const startWork = () => {
  spent = 0;
};
export function charge(units: number) {
  spent += units;
  if (spent > 400000) fail('This expression takes too much work. Split it into parts.');
}
const MID = 1n << 256n;
const BIG = 1n << 1024n;
const HUGE = 1n << 2400n;

export function bgcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  const w = b > HUGE ? 10 : b > BIG ? 4 : b > MID ? 1 : 0;
  let n = 0;
  while (b) {
    [a, b] = [b, a % b];
    n++;
  }
  charge(n * w + 1);
  return a;
}

export const tooBig = (): never =>
  fail('A value in this calculation has more than 1,000 digits, which is the limit.');

export function q(n: bigint, d = 1n, approx = false): Q {
  if (d === 0n) fail('Division by zero is undefined.');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  if (d !== 1n) {
    const g = bgcd(n, d);
    n /= g;
    d /= g;
  }
  if (approx) return shrink(n, d);
  if (babs(n) >= LIMIT || d >= LIMIT) tooBig();
  return { n, d };
}

const digits = (a: bigint) => babs(a).toString().length;
export const pow10 = (k: number) => 10n ** BigInt(k);

/** Keeps an approximation to a bounded number of significant digits. */
function shrink(n: bigint, d: bigint): Q {
  if (n === 0n) return { n, d: 1n, approx: true };
  const mag = digits(n) - digits(d);
  if (mag > MAX_DIGITS - 1) tooBig();
  const places = Math.min(APPROX_DIGITS - mag, MAX_DIGITS - 1);
  const s = pow10(Math.abs(places));
  const scaled = places >= 0 ? roundDiv(n * s, d, 'away') : roundDiv(n, d * s, 'away');
  let [a, b] = places >= 0 ? [scaled, s] : [scaled * s, 1n];
  const g = bgcd(a, b) || 1n;
  a /= g;
  b /= g;
  if (babs(a) >= LIMIT) tooBig();
  return { n: a, d: b, approx: true };
}

export type Rounding = 'away' | 'even';

/** n / d rounded to an integer, d > 0. */
export function roundDiv(n: bigint, d: bigint, mode: Rounding): bigint {
  const a = babs(n);
  let w = a / d;
  const twice = (a % d) * 2n;
  if (twice > d || (twice === d && (mode === 'away' || w % 2n === 1n))) w++;
  return n < 0n ? -w : w;
}

export const floorDiv = (n: bigint, d: bigint) => {
  const w = n / d;
  return n < 0n && w * d !== n ? w - 1n : w;
};

const ap = (a: Q, b: Q) => !!(a.approx || b.approx);
export const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d, ap(a, b));
export const neg = (a: Q): Q => ({ ...a, n: -a.n });
export const sub = (a: Q, b: Q) => add(a, neg(b));
export const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d, ap(a, b));
export const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n, ap(a, b));

export function mod(a: Q, b: Q): Q {
  if (b.n === 0n) fail('Modulo by zero is undefined.');
  const x = a.n * b.d;
  let y = b.n * a.d;
  const d = a.d * b.d;
  const sign = y < 0n ? -1n : 1n;
  y *= sign;
  const v = x * sign;
  return q((v - floorDiv(v, y) * y) * sign, d, ap(a, b));
}

export function int(a: Q, what: string): bigint {
  if (a.d !== 1n) fail(`${what} needs a whole number.`);
  return a.n;
}

const bits = (a: bigint) => babs(a).toString(2).length;

/** A nonnegative value m * 10^x with a bounded number of digits in m. */
interface Float {
  m: bigint;
  x: number;
}
const GUARD = APPROX_DIGITS + 20;

function trim(m: bigint, x: number): Float {
  const cut = digits(m) - GUARD;
  return cut > 0 ? { m: roundDiv(m, pow10(cut), 'away'), x: x + cut } : { m, x };
}

/** Raises an approximation to a power, trimming as it goes so only the result's size counts. */
function approxPower(a: Q, e: bigint): Q {
  let k = babs(e);
  const [num, den] = e < 0n ? [a.d, babs(a.n)] : [babs(a.n), a.d];
  const shift = GUARD - (digits(num) - digits(den));
  let base =
    shift >= 0
      ? trim((num * pow10(shift)) / den, -shift)
      : trim(num / (den * pow10(-shift)), -shift);
  let r: Float = { m: 1n, x: 0 };
  const times = (p: Float, o: Float): Float => {
    const t = trim(p.m * o.m, p.x + o.x);
    const mag = digits(t.m) - 1 + t.x;
    if (mag > MAX_DIGITS) tooBig();
    if (mag < -MAX_DIGITS - 2) return { m: 0n, x: 0 };
    return t;
  };
  charge(2000);
  while (k > 0n) {
    if (k % 2n === 1n) r = times(r, base);
    k /= 2n;
    if (r.m === 0n) break;
    if (k > 0n) {
      // A base this close to 1 cannot move the result, however large k is.
      if (base.x <= 0 && base.m === pow10(-base.x)) break;
      base = times(base, base);
    }
  }
  const n = a.n < 0n && babs(e) % 2n === 1n ? -r.m : r.m;
  return r.x >= 0 ? shrink(n * pow10(r.x), 1n) : shrink(n, pow10(-r.x));
}

export function power(a: Q, e: Q): Q {
  if (e.d !== 1n) fail('Exponents must be whole numbers. For a square root use sqrt(x).');
  if (a.n === 0n && e.n < 0n) fail('Zero cannot be raised to a negative power.');
  const k = babs(e.n);
  const size = Math.max(bits(a.n), bits(a.d));
  const approx = ap(a, e);
  let n: bigint;
  let d: bigint;
  if (size <= 1) {
    n = a.n === 0n ? (k === 0n ? 1n : 0n) : a.n < 0n && k % 2n === 0n ? 1n : a.n;
    d = 1n;
  } else if (approx && k * BigInt(size - 1) > 1000n) {
    return approxPower(a, e.n);
  } else {
    if (k * BigInt(size - 1) > 3400n) tooBig();
    n = a.n ** k;
    d = a.d ** k;
  }
  return e.n < 0n ? q(d, n, approx) : q(n, d, approx);
}

export const MAX_FACT = 449;
export function factorial(a: Q): Q {
  const n = int(a, 'Factorial');
  if (n < 0n) fail('Factorial needs a whole number that is zero or more.');
  if (n > BigInt(MAX_FACT)) fail(`Factorial is limited to ${MAX_FACT}!.`);
  let r = 1n;
  for (let i = 2n; i <= n; i++) r *= i;
  return q(r, 1n, a.approx);
}

export function isqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(bits(n) / 2));
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

export function sqrt(a: Q, allowApprox: boolean): Q {
  if (a.n < 0n) fail('The square root of a negative number is not real.');
  const rn = isqrt(a.n);
  const rd = isqrt(a.d);
  if (rn * rn === a.n && rd * rd === a.d) return q(rn, rd, a.approx);
  if (!allowApprox)
    fail('That square root is irrational. Allow approximate roots to get a marked estimate.');
  const places = Math.min(
    APPROX_DIGITS + 5 - Math.floor((digits(a.n) - digits(a.d)) / 2),
    MAX_DIGITS - 5,
  );
  const s = pow10(2 * Math.abs(places));
  const r = isqrt(places >= 0 ? (a.n * s) / a.d : a.n / (a.d * s));
  const t = pow10(Math.abs(places));
  return places >= 0 ? q(r, t, true) : q(r * t, 1n, true);
}

export function roundTo(a: Q, places: Q | undefined, mode: Rounding): Q {
  const p = places ? int(places, 'The number of decimal places') : 0n;
  if (babs(p) > BigInt(MAX_DIGITS)) fail('round() takes between -1000 and 1000 decimal places.');
  const s = pow10(Math.abs(Number(p)));
  return p >= 0n
    ? q(roundDiv(a.n * s, a.d, mode), s, a.approx)
    : q(roundDiv(a.n, a.d * s, mode) * s, 1n, a.approx);
}

export const fracText = (a: Q) => (a.d === 1n ? a.n.toString() : `${a.n}/${a.d}`);

function fixed(w: bigint, places: number): string {
  const s = babs(w)
    .toString()
    .padStart(places + 1, '0');
  const body = places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s;
  return (w < 0n ? '-' : '') + body;
}

/** The value rounded to `places` decimals, trailing zeros kept. */
export const rounded = (a: Q, places: number, mode: Rounding) =>
  fixed(roundDiv(a.n * pow10(places), a.d, mode), places);

export interface Expansion {
  text: string;
  kind: 'integer' | 'terminating' | 'repeating' | 'truncated' | 'approximate';
  period: number | null;
}

export function expand(a: Q, most: number, mode: Rounding): Expansion {
  if (a.approx) {
    // About 30 significant digits, well inside the 60 carried.
    const m = babs(a.n);
    let mag = digits(m) - digits(a.d);
    if (mag >= 0 ? m < a.d * pow10(mag) : m * pow10(-mag) < a.d) mag--;
    const places = Math.max(0, Math.min(most + Math.max(0, -mag - 1), 29 - mag));
    let t = rounded(a, places, mode);
    if (t.includes('.')) {
      let e = t.length;
      while (t[e - 1] === '0') e--;
      if (t[e - 1] === '.') e--;
      t = t.slice(0, e);
    }
    return { text: t, kind: 'approximate', period: null };
  }
  if (a.d === 1n) return { text: a.n.toString(), kind: 'integer', period: null };
  const sign = a.n < 0n ? '-' : '';
  const n = babs(a.n);
  const whole = (n / a.d).toString();
  let rest = a.d;
  let twos = 0;
  let fives = 0;
  while (rest % 2n === 0n) {
    rest /= 2n;
    twos++;
  }
  while (rest % 5n === 0n) {
    rest /= 5n;
    fives++;
  }
  const pre = Math.max(twos, fives);
  const r0 = n % a.d;
  const gen = (count: number) => ((r0 * pow10(count)) / a.d).toString().padStart(count, '0');
  if (rest === 1n) {
    return { text: `${sign}${whole}.${gen(pre)}`, kind: 'terminating', period: null };
  } else if (pre < most) {
    // After `pre` digits the expansion is in its cycle.
    const start = (r0 * pow10(pre)) % a.d;
    let r = start;
    let period = 0;
    do {
      r = (r * 10n) % a.d;
      period++;
    } while (r !== start && pre + period <= most);
    if (r === start && pre + period <= most) {
      const all = gen(pre + period);
      return {
        text: `${sign}${whole}.${all.slice(0, pre)}(${all.slice(pre)})`,
        kind: 'repeating',
        period,
      };
    }
  }
  return { text: `${sign}${whole}.${gen(most)}…`, kind: 'truncated', period: null };
}
