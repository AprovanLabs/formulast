import { check, f, type When } from 'formulast';

// Field builders and cautions for the valuation, risk, and derivatives formulas.

export const LIMIT = 1e13;

export const ESTIMATE =
  'This is an educational estimate and not investment advice. Actual outcomes can differ widely.';

export const LEVERAGE =
  'Leveraged trading can lose more than you deposit. This estimate is for education only and is not investment advice.';

type Extra = { help?: string; when?: When; advanced?: boolean };

/** A required amount between `min` and the shared limit. */
export const cash = (label: string, min = 0, o: Extra = {}) =>
  f.money({ label, min, max: LIMIT, ...o });
/** An amount that starts at zero. */
export const zero = (label: string, min = 0, o: Extra = {}) =>
  f.money({ label, min, max: LIMIT, default: 0, ...o });
/** An amount that may be left out. */
export const maybe = (label: string, min = 0, o: Extra = {}) =>
  f.optional(f.money({ label, min, max: LIMIT, ...o }));

export const dollars = (label: string, help?: string) => f.money({ label, help });
export const percent = (label: string, decimals = 2, help?: string) =>
  f.percent({ label, decimals, help });
export const figure = (label: string, decimals?: number, help?: string) =>
  f.number({ label, decimals, help });
export const remark = (label = 'Note') => f.optional(f.text({ label }));

/** Insists on a value for an input that only some branches use. */
export function need(v: number | null, field: string, what: string): number {
  check(v !== null, `Enter ${what}.`, field);
  return v;
}
