import { check, f } from 'formulast';

export const BIG = 1e12;

/** A plain quantity that may be negative. */
export const quantity = (label: string, help?: string) =>
  f.number({ label, help, min: -BIG, max: BIG });

/** Refuses a divisor too close to zero to give a meaningful ratio. */
export function nonzero(x: number, message: string, field: string) {
  check(Math.abs(x) >= 1e-9, message, field);
  return x;
}

export const nameOf = (name: string, i: number, fallback: string) =>
  name.trim() || `${fallback} ${i + 1}`;
