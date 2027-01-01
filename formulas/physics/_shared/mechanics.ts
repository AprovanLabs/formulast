import { check, f, type When } from 'formulast';

export const C = 299792458;
export const H = 6.62607015e-34;
export const KB = 1.380649e-23;
export const QE = 1.602176634e-19;
export const MU0 = 1.25663706127e-6;
export const EPS0 = 8.8541878188e-12;
export const COULOMB = 1 / (4 * Math.PI * EPS0);
export const SIGMA = 5.670374419e-8;
export const WIEN = 2.897771955e-3;
export const G0 = 9.80665;

export const NIST = {
  title: 'NIST, CODATA values of the fundamental physical constants',
  url: 'https://physics.nist.gov/cuu/Constants/',
};

/** A source in OpenStax University Physics. */
export function textbook(volume: 1 | 2 | 3, page: string, name: string) {
  const [ch, sec] = page.split('-');
  return {
    title: `OpenStax University Physics Volume ${volume}, ${ch}.${sec} ${name}`,
    url: `https://openstax.org/books/university-physics-volume-${volume}/pages/${page}`,
  };
}

export const g = () =>
  f.number({ label: 'Gravity', unit: 'm/s²', min: 0.01, max: 1000, default: G0, advanced: true });

/** The value of a conditional input that callers must give when it applies. */
export function need(v: number | null, field: string, what: string): number {
  check(v !== null, `Enter ${what}.`, field);
  return v;
}

/** A conditional input without a default. */
export const asked = (
  label: string,
  unit: string | undefined,
  min: number,
  max: number,
  when: When,
  help?: string,
) => f.optional(f.number({ label, unit, min, max, when, help }));

/** Name of the one input left blank. */
export function missing<T extends string>(given: Record<T, number | null>, message: string): T {
  const blank = (Object.keys(given) as T[]).filter((k) => given[k] === null);
  check(blank.length === 1, message);
  return blank[0];
}

/** Drops rounding dust such as cos(90°). */
export const clean = (x: number, scale = 1) => (Math.abs(x) < 1e-12 * Math.abs(scale) ? 0 : x);
