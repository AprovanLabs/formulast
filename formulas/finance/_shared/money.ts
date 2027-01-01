import { f, formatValue, plural, solve } from 'formulast';

export const MAX = 1e10;

interface Extra {
  help?: string;
  min?: number;
  max?: number;
  step?: number;
  default?: number;
  advanced?: boolean;
}

/** A required amount above zero. */
export const amount = (label: string, o: Extra = {}) => f.money({ label, min: 1, max: MAX, ...o });
/** An amount that may be zero and defaults to it. */
export const extra = (label: string, o: Extra = {}) =>
  f.money({ label, min: 0, max: MAX, default: 0, ...o });
/** A percentage input. */
export const rate = (label: string, o: Extra = {}) =>
  f.percent({ label, min: 0, max: 100, step: 0.25, ...o });

export const money = (label: string, help?: string) => f.money({ label, help });
export const pct = (label: string, decimals = 2, help?: string) =>
  f.percent({ label, decimals, help });
export const dollars = (v: number) =>
  formatValue({ kind: 'number', format: 'money', label: '' }, v);

export const PLAN = 'An estimate for planning, not financial advice.';
export const LENDER = 'An estimate for planning. Your lender’s figures may differ.';

/** Drops rounding dust left by floating-point arithmetic. */
export const clean = (v: number, scale = 1) =>
  Math.abs(v) <= 1e-12 * Math.max(1, Math.abs(scale)) ? 0 : v;

/** "3 years, 2 months". */
export function duration(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (!y && !m) return '0 months';
  return [y ? plural(y, 'year') : '', m ? plural(m, 'month') : ''].filter(Boolean).join(', ');
}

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

export const REG_Z = {
  title: '12 CFR Part 1026, Appendix J: Annual Percentage Rate Computations',
  url: 'https://www.ecfr.gov/current/title-12/chapter-X/part-1026/appendix-Appendix%20J%20to%20Part%201026',
};
