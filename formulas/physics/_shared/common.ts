import { check, f } from 'formulast';

export const G = 6.6743e-11;
export const C = 299792458;
export const H = 6.62607015e-34;
export const EV = 1.602176634e-19;
export const NA = 6.02214076e23;

export const CODATA = {
  title: 'NIST, CODATA values of the fundamental physical constants',
  url: 'https://physics.nist.gov/cuu/Constants/',
};

export const gravity = () =>
  f.number({
    label: 'Gravity',
    unit: 'm/s²',
    min: 0.01,
    max: 1000,
    default: 9.80665,
    advanced: true,
  });

/** Refuses unless exactly `n` of the given values are filled in. */
export function exactly(n: number, values: (number | null)[], message: string) {
  check(values.filter((v) => v !== null).length === n, message);
}

/** A length of time in the largest sensible unit. */
export function duration(seconds: number): string {
  const units: [number, string][] = [
    [365.25 * 86400, 'years'],
    [86400, 'days'],
    [3600, 'hours'],
    [60, 'minutes'],
  ];
  for (const [size, name] of units)
    if (seconds >= size) return `${Number((seconds / size).toPrecision(4))} ${name}`;
  return `${Number(seconds.toPrecision(4))} seconds`;
}

/** `follows` cases that give a field the unit named by each option of a choice. */
export function unitsBy(input: string, units: Record<string, string>) {
  const cases: Record<string, { unit: string }> = {};
  for (const k of Object.keys(units)) cases[k] = { unit: units[k] };
  return { [input]: cases };
}
