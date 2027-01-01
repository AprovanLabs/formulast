import { type Conditions, f, formatValue } from 'formulast';
import { inCurrency } from 'formulast/lib/money';

type Extra = {
  help?: string;
  min?: number;
  max?: number;
  step?: number;
  default?: number;
  advanced?: boolean;
  when?: Conditions;
};

/** A money input shown in the chosen currency. */
export const amount = (label: string, o: Extra = {}) =>
  f.money({ label, min: 0, max: 1e9, ...o, follows: inCurrency() });

/** A percentage input. */
export const rate = (label: string, o: Extra = {}) =>
  f.percent({ label, min: 0, max: 100, step: 0.25, ...o });

/** A money output shown in the chosen currency. */
export const money = (label: string, o: { help?: string; decimals?: number } = {}) =>
  f.money({ label, ...o, follows: inCurrency() });

export const pct = (label: string, decimals = 1, help?: string) =>
  f.percent({ label, decimals, help });

/** A whole amount as text, for sentences. */
export const say = (v: number, currency: string) =>
  formatValue({ kind: 'number', format: 'money', label: '', currency, decimals: 0 }, v);

/** Whether two amounts agree to within rounding. */
export const near = (a: number, b: number, scale = 1) =>
  Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b), Math.abs(scale));
