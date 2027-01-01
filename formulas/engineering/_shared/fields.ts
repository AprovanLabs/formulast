import { type Change, check, f, type When } from 'formulast';

type Extra = {
  help?: string;
  default?: number;
  step?: number;
  advanced?: boolean;
  when?: When;
  decimals?: number;
  grouping?: boolean;
  follows?: Record<string, Record<string, Change<number>>>;
};

export const FT = 0.3048; // m
export const ACRE = 4046.8564224; // m²
export const GAL = 3.785411784; // L
export const ATM = 101.325; // kPa
export const K0 = 273.15;
export const R_GAS = 8.314462618; // J/mol·K

/** A number input. Pass '' for no unit. */
export const num = (label: string, unit: string, min: number, max: number, extra: Extra = {}) =>
  f.number({ label, unit: unit || undefined, min, max, ...extra });

/** An optional number input. */
export const opt = (label: string, unit: string, min: number, max: number, extra: Extra = {}) =>
  f.optional(num(label, unit, min, max, extra));

/** A number input shown only while `when` holds. Read it with `need`. */
export const only = (
  when: When,
  label: string,
  unit: string,
  min: number,
  max: number,
  extra: Extra = {},
) => opt(label, unit, min, max, { ...extra, when });

export function need<T>(v: T | null, name: string, label: string): T {
  check(v !== null, `Enter ${label}.`, name);
  return v;
}

/** A number output. */
export const out = (label: string, unit = '', extra: Extra = {}) =>
  f.number({ label, unit: unit || undefined, ...extra });

/** A number output that may be absent. */
export const maybe = (label: string, unit = '', extra: Extra = {}) =>
  f.optional(out(label, unit, extra));

export const pct = (label: string, decimals = 1, help?: string) =>
  f.percent({ label, decimals, help });

export const note = (label: string) => f.optional(f.text({ label }));

/** Hidden output naming the headline. */
export const solved = f.text({ label: 'Solved for', help: 'The output key of the solved value.' });

export const units = f.choice({
  label: 'Units',
  options: { metric: 'Metric', us: 'US customary' },
  default: 'metric',
});

/** Changes that apply when `units` is US customary. */
export const us = (unit: string, more: Change<number> = {}) => ({
  units: { us: { unit, ...more } },
});

/** A length input in meters or feet. */
export const len = (label: string, min: number, max: number, extra: Extra = {}) =>
  num(label, 'm', min, max, { follows: us('ft'), ...extra });

export const lenOut = (label: string, decimals?: number, help?: string) =>
  out(label, 'm', { decimals, help, follows: us('ft') });

export const lenMaybe = (label: string, decimals?: number, help?: string) =>
  maybe(label, 'm', { decimals, help, follows: us('ft') });

/** Whole number at or above x, ignoring rounding noise. */
export const ceil = (x: number) => Math.ceil(x - 1e-9 * Math.max(1, Math.abs(x)));

export const circle = (d: number) => (Math.PI * d * d) / 4;
