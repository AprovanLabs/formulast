// Loan and investment math. Rates are fractions per period: 0.005 is 0.5% a month.
import { f } from '../core/fields';
import { CURRENCIES, formatValue } from '../core/format';
import { solve } from '../core/helpers';

/** An amount as text, such as "$1,234.50" or "€1,234.50". */
export const moneyText = (v: number, currency?: string) =>
  formatValue({ kind: 'number', format: 'money', label: '', currency }, v);

const COMMON = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'JPY'];

/** A choice of currency, to pair with `inCurrency` on money fields. */
export const currencyInput = (codes: string[] = COMMON) =>
  f.choice({
    label: 'Currency',
    default: codes[0],
    advanced: true,
    options: Object.fromEntries(
      codes.map((c) => [
        c,
        CURRENCIES[c]?.trim() && CURRENCIES[c].trim() !== c ? `${c} (${CURRENCIES[c].trim()})` : c,
      ]),
    ),
  });

/** `follows` that shows a money field in the currency chosen in input `input`. */
export const inCurrency = (codes: string[] = COMMON, input = 'currency') => ({
  [input]: Object.fromEntries(codes.map((c) => [c, { currency: c }])),
});

/** Drops rounding dust left by floating-point arithmetic. */
export const clean = (v: number, scale = 1) =>
  Math.abs(v) <= 1e-12 * Math.max(1, Math.abs(scale)) ? 0 : v;

/** (1 + r)^n − 1, accurate for tiny rates. */
export const growth = (r: number, n: number) => Math.expm1(n * Math.log1p(r));

/** Present value of `n` payments of 1 made at the end of each period. */
export const annuity = (r: number, n: number) => (Math.abs(r) < 1e-12 ? n : -growth(r, -n) / r);

/** Future value of `n` deposits of 1 made at the end of each period. */
export const sinking = (r: number, n: number) => (Math.abs(r) < 1e-12 ? n : growth(r, n) / r);

/** Level payment that repays `principal` in `n` periods. */
export const payment = (principal: number, r: number, n: number) => principal / annuity(r, n);

/** Balance left after `k` level payments. */
export const remaining = (principal: number, r: number, pay: number, k: number) =>
  Math.max(0, clean(principal * (1 + growth(r, k)) - pay * sinking(r, k), principal));

/**
 * The periodic rate at which `n` payments of `pay`, starting `first` periods from now,
 * are worth `received`. Null when no rate between −99% and 1000% per period fits.
 */
export function impliedRate(received: number, pay: number, n: number, first = 1) {
  if (Math.abs(pay * n - received) <= 1e-12 * received) return 0;
  const gap = (r: number) => pay * annuity(r, n) * Math.exp((1 - first) * Math.log1p(r)) - received;
  // Keep the search where (1 + r)^n stays finite.
  const span = 600 / Math.max(n, 1);
  return solve(gap, Math.max(-0.99, Math.expm1(-span)), Math.min(10, Math.expm1(span)));
}

/** Value now of flows, the first one now and each later one a period apart. */
export const npv = (r: number, flows: readonly number[]) =>
  flows.reduce((t, x, i) => t + x / (1 + r) ** i, 0);

/** The rate per period nearest zero at which flows break even, or null. */
export function irr(flows: readonly number[]): number | null {
  const all = irrs(flows.slice());
  return all.length ? all.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a)) : null;
}

/**
 * Splits `total` by weights into parts rounded to `places` decimals that add up exactly.
 * Leftover units go to the largest remainders.
 */
export function allocate(total: number, weights: readonly number[], places = 2): number[] {
  const k = 10 ** places;
  const whole = Math.round(total * k);
  const sum = weights.reduce((t, w) => t + w, 0);
  const raw = weights.map((w) => (whole * w) / sum);
  const parts = raw.map(Math.floor);
  let left = whole - parts.reduce((t, p) => t + p, 0);
  const order = raw
    .map((_, i) => i)
    .sort((a, b) => raw[b] - parts[b] - (raw[a] - parts[a]) || a - b);
  for (let i = 0; left > 0 && order.length; i = (i + 1) % order.length, left--) parts[order[i]]++;
  return parts.map((p) => p / k);
}

/** NPV of flows at log-growth g = ln(1 + r). */
function npvAt(flows: number[], g: number): number {
  const step = Math.exp(-g);
  let d = 1;
  let t = 0;
  for (let i = 0; i < flows.length; i++) {
    t += flows[i] * d;
    d *= step;
  }
  return t;
}

/** The slope of NPV with respect to g. */
function slopeAt(flows: number[], g: number): number {
  const step = Math.exp(-g);
  let d = step;
  let t = 0;
  for (let i = 1; i < flows.length; i++) {
    t -= i * flows[i] * d;
    d *= step;
  }
  return t;
}

/** The combined size of the discounted flows, which sets the scale of rounding error. */
function scaleAt(flows: number[], g: number): number {
  const step = Math.exp(-g);
  let d = 1;
  let t = 0;
  for (let i = 0; i < flows.length; i++) {
    t += Math.abs(flows[i]) * d;
    d *= step;
  }
  return t;
}

/** How often the nonzero flows change sign, which caps the number of IRRs. */
function signChanges(flows: number[]): number {
  let n = 0;
  let last = 0;
  for (const x of flows) {
    if (x === 0) continue;
    if (x * last < 0) n++;
    last = x;
  }
  return n;
}

/** Illinois false position, which converges quickly and stays bracketed. */
function refine(
  fn: (flows: number[], g: number) => number,
  flows: number[],
  a: number,
  fa: number,
  b: number,
  fb: number,
): number {
  let side = 0;
  let c = a;
  for (let i = 0; i < 100; i++) {
    c = (a * fb - b * fa) / (fb - fa);
    if (!(c > Math.min(a, b) && c < Math.max(a, b))) c = (a + b) / 2;
    if (Math.abs(b - a) < 1e-13) break;
    const fc = fn(flows, c);
    if (fc === 0) return c;
    if (fc * fb > 0) {
      if (side === -1) fa /= 2;
      side = -1;
    } else {
      a = b;
      fa = fb;
      if (side === 1) fa /= 2;
      side = 1;
    }
    b = c;
    fb = fc;
  }
  return c;
}

/** Every rate between −99% and 10,000% per period at which NPV reaches zero. */
export function irrs(flows: number[]): number[] {
  const lo = Math.log(0.01);
  const hi = Math.log(101);
  const N = 240;
  const roots: number[] = [];
  const add = (g: number) => roots.push(Math.expm1(g));
  const several = signChanges(flows) > 1;
  let a = lo;
  let fa = npvAt(flows, a);
  let sa = several ? slopeAt(flows, a) : 0;
  if (fa === 0) add(a);
  for (let i = 1; i <= N && roots.length < 5; i++) {
    const b = lo + ((hi - lo) * i) / N;
    const fb = npvAt(flows, b);
    const sb = several ? slopeAt(flows, b) : 0;
    if (fb === 0) add(b);
    else if (fa !== 0 && fa < 0 !== fb < 0) add(refine(npvAt, flows, a, fa, b, fb));
    else if (
      several &&
      fa !== 0 &&
      Number.isFinite(fa + fb + sa + sb) &&
      // NPV heads toward zero and turns back inside this step: a close pair of roots may hide here.
      sa < 0 !== fa < 0 &&
      sa !== 0 &&
      (sb === 0 || sb < 0 === fb < 0)
    ) {
      const m = sb === 0 ? b : refine(slopeAt, flows, a, sa, b, sb);
      const fm = npvAt(flows, m);
      if (Math.abs(fm) <= 1e-13 * scaleAt(flows, m)) add(m);
      else if (fm < 0 !== fa < 0) {
        add(refine(npvAt, flows, a, fa, m, fm));
        add(refine(npvAt, flows, m, fm, b, fb));
      }
    }
    a = b;
    fa = fb;
    sa = sb;
  }
  return roots;
}
