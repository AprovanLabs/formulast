import { f } from 'formulast';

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

export const TAX =
  'An estimate from the rates you enter, not tax advice. Check current rules with your tax authority or an adviser.';

export const PERIODS = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12, annually: 1 };
export const PERIOD_NAMES = {
  weekly: 'Weekly',
  biweekly: 'Every two weeks',
  semimonthly: 'Twice a month',
  monthly: 'Monthly',
  annually: 'Yearly',
};

/** Splits an amount into its parts before and after a tax on consumption. */
export function consumptionTax(value: number, percent: number, included: boolean) {
  const t = percent / 100;
  const net = included ? value / (1 + t) : value;
  const tax = included ? (value * t) / (1 + t) : value * t;
  return { net, tax, gross: included ? value : value + tax };
}
