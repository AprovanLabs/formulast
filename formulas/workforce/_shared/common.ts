import { f } from 'formulast';

type Opts = Parameters<typeof f.number>[0];
type Extra = Partial<Omit<Opts, 'label'>>;

export const MAX = 1e12;

/** A required amount of money. */
export const amount = (label: string, o: Extra = {}) =>
  f.money({ label, min: 0, max: MAX, ...o });
/** An amount of money that defaults to nothing. */
export const extra = (label: string, o: Extra = {}) => amount(label, { default: 0, ...o });

export const name = (label: string, o: Partial<Parameters<typeof f.text>[0]> = {}) =>
  f.text({ label, maxLength: 60, ...o });

export const money = (label: string, help?: string) => f.money({ label, help });
export const pct = (label: string, decimals = 1, help?: string) =>
  f.percent({ label, decimals, help });
export const num = (label: string, decimals = 1, unit?: string, help?: string) =>
  f.number({ label, decimals, unit, help });

/** A row's name, or a stand-in when it was left blank. */
export const named = (s: string, i: number, what = 'Item') => s.trim() || `${what} ${i + 1}`;

/** Whole units needed, ignoring floating-point dust. */
export const up = (x: number) => Math.ceil(x - Math.abs(x) * 1e-12);

export const EMPLOYMENT =
  'A planning estimate. Employment law, contracts, and company policy vary by place and take precedence over this figure.';
