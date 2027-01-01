import { check, f } from 'formulast';

export const MAX = 1e12;

export const amount = (label: string, help?: string) => f.money({ label, help, min: 0, max: MAX });
export const positive = (label: string, help?: string) =>
  f.money({ label, help, min: 0.01, max: MAX });
export const extra = (label: string, help?: string) =>
  f.money({ label, help, min: 0, max: MAX, default: 0 });
export const rate = (label: string, def?: number, help?: string) =>
  f.percent({ label, help, min: 0, max: 100, default: def });

export const money = (label: string, help?: string) => f.money({ label, help });
export const pct = (label: string, decimals = 1, help?: string) =>
  f.percent({ label, decimals, help });
export const num = (label: string, decimals = 2, help?: string) =>
  f.number({ label, decimals, help });
export const text = (label: string, help?: string) => f.text({ label, help });

export const POLICY =
  'An estimate for illustration. Your policy wording and local rules decide what is actually paid or owed.';
export const ACTUARIAL =
  'A simplified actuarial calculation for study and screening. Pricing and reserving decisions need professional review.';

export const RATEMAKING = {
  title: 'Werner and Modlin, Basic Ratemaking, Casualty Actuarial Society (2016)',
  url: 'https://www.casact.org/sites/default/files/2021-03/5_Werner_Modlin.pdf',
};

/** A value that the chosen mode requires. */
export function need<T>(v: T | null, field: string, what: string): T {
  check(v !== null, `Enter ${what}.`, field);
  return v;
}
