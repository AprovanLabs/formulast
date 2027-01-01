import { check, f, type When } from 'formulast';

export const R = 8.314462618;
export const FARADAY = 96485.33212;
/** Gas constant in L·atm/(mol·K). */
export const R_ATM = (R * 1000) / 101325;
export const R_BAR = R / 100;

export const NIST = {
  title: 'NIST, CODATA values of the fundamental physical constants',
  url: 'https://physics.nist.gov/cuu/Constants/',
};
export const textbook = (page: string, name: string) => {
  const [ch, sec] = page.split('-');
  return {
    title: `OpenStax Chemistry 2e, ${ch}.${sec} ${name}`,
    url: `https://openstax.org/books/chemistry-2e/pages/${page}`,
  };
};

export const kelvin = (c: number) => c + 273.15;
export const temperature = (label = 'Temperature', value = 25, min = -250, max = 5000) =>
  f.number({ label, unit: '°C', min, max, default: value });

/** The value of a conditional input that callers must give when it applies. */
export function need<T>(v: T | null, field: string, what: string): T {
  check(v !== null, `Enter ${what}.`, field);
  return v;
}
export const asked = (
  label: string,
  unit: string | undefined,
  min: number,
  max: number,
  when: When,
  help?: string,
) => f.optional(f.number({ label, unit, min, max, when, help }));

export function missing<T extends string>(given: Record<T, number | null>, message: string): T {
  const blank = (Object.keys(given) as T[]).filter((k) => given[k] === null);
  check(blank.length === 1, message);
  return blank[0];
}

/** Root of an increasing function on (0, hi], bisecting in log space for relative precision. */
export function logRoot(fn: (x: number) => number, hi: number): number {
  let b = Math.log(hi);
  let a = b - 700;
  if (fn(Math.exp(a)) >= 0) return Math.exp(a);
  for (let i = 0; i < 200; i++) {
    const m = (a + b) / 2;
    if (m === a || m === b) break;
    if (fn(Math.exp(m)) < 0) a = m;
    else b = m;
  }
  return Math.exp((a + b) / 2);
}

/** Unit labels that follow the `unit` input from pressureUnit(), for a field written in atm. */
export const byPressureUnit = {
  unit: {
    kpa: { unit: 'kPa' },
    bar: { unit: 'bar' },
    mmhg: { unit: 'mmHg' },
    psi: { unit: 'psi' },
  },
};
