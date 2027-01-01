import { check, f } from 'formulast';

export const MAX = 1e12;

/** A required amount of zero or more. */
export const amount = (label: string, help?: string) => f.money({ label, help, min: 0, max: MAX });
/** A required positive number. */
export const positive = (label: string, help?: string, max = 1e9) =>
  f.number({ label, help, min: 1e-6, max });

export const money = (label: string, help?: string) => f.money({ label, help });
export const pct = (label: string, decimals = 2, help?: string) =>
  f.percent({ label, decimals, help });
export const num = (label: string, decimals = 2, help?: string) =>
  f.number({ label, decimals, help });
export const text = (label: string, help?: string) => f.text({ label, help });

export const near = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

export const OPENSTAX = {
  title: 'OpenStax, Principles of Economics 3e',
  url: 'https://openstax.org/details/books/principles-economics-3e',
};

/** A value that the chosen mode requires. */
export function need<T>(v: T | null, field: string, what: string): T {
  check(v !== null, `Enter ${what}.`, field);
  return v;
}
