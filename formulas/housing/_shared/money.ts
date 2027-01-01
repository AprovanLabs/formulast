import { f, formatValue, plural } from 'formulast';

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
export const loanRate = (label = 'Interest rate', o: Extra = {}) =>
  rate(label, { max: 30, step: 0.125, ...o });
export const term = (label = 'Loan term', o: Extra = {}) =>
  f.integer({ label, unit: 'years', min: 1, max: 40, default: 30, ...o });

export const money = (label: string, help?: string) => f.money({ label, help });
export const pct = (label: string, decimals = 2, help?: string) =>
  f.percent({ label, decimals, help });
export const dollars = (v: number) =>
  formatValue({ kind: 'number', format: 'money', label: '' }, v);

export const LENDER = 'An estimate for planning. Your lender’s figures may differ.';
export const INVEST =
  'An estimate for screening, not investment advice. Check the figures before you buy.';

export const clean = (v: number, scale = 1) =>
  Math.abs(v) <= 1e-10 * Math.max(1, Math.abs(scale)) ? 0 : v;

export function duration(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (!y && !m) return '0 months';
  return [y ? plural(y, 'year') : '', m ? plural(m, 'month') : ''].filter(Boolean).join(', ');
}

const growth = (r: number, n: number) => Math.expm1(n * Math.log1p(r));
const tiny = (r: number) => Math.abs(r) < 1e-12;

/** Present value of `n` end-of-period payments of 1. */
export const annuity = (r: number, n: number) => (tiny(r) ? n : -growth(r, -n) / r);

/** Level payment that repays `principal` in `n` periods. */
export const payment = (principal: number, r: number, n: number) => principal / annuity(r, n);

/** Balance left after `k` level payments on an `n`-period loan. */
export function remaining(principal: number, r: number, n: number, k: number) {
  if (k >= n) return 0;
  return payment(principal, r, n) * annuity(r, n - k);
}

export const PMI_SOURCE = {
  title:
    'Consumer Financial Protection Bureau, When can I remove private mortgage insurance (PMI) from my loan?',
  url: 'https://www.consumerfinance.gov/ask-cfpb/when-can-i-remove-private-mortgage-insurance-pmi-from-my-loan-en-202/',
};
