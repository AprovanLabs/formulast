import { check, f } from 'formulast';

export const C = 299792458;
export const db = (ratio: number) => 10 * Math.log10(ratio);
export const lin = (d: number) => 10 ** (d / 10);
/** Gain of a half-wave dipole over an isotropic radiator, in dB. */
export const DIPOLE = 2.15;

export const P525 = {
  title: 'ITU-R P.525, Calculation of free-space attenuation',
  url: 'https://www.itu.int/rec/R-REC-P.525/en',
};

export function need<T>(v: T | null, field: string, what: string): T {
  check(v !== null, `Enter ${what}.`, field);
  return v;
}

const PREFIX: [number, string][] = [
  [1e9, 'G'],
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
  [1e-12, 'p'],
  [1e-15, 'f'],
];
/** "4.7 µH" with three significant digits. */
export function si(x: number, unit: string): string {
  const v = Number(x.toPrecision(3));
  const [k, p] = PREFIX.find(([s]) => Math.abs(v) >= s) ?? PREFIX[PREFIX.length - 1];
  return `${Number((v / k).toPrecision(3))} ${p}${unit}`;
}

export const powerUnit = (def: 'w' | 'dbm') =>
  f.choice({ label: 'Power unit', default: def, options: { w: 'Watts', dbm: 'dBm' } });
export const toDbm = (v: number, unit: string, field: string) => {
  if (unit === 'dbm') {
    check(v >= -100 && v <= 120, 'Enter a power between −100 and 120 dBm.', field);
    return v;
  }
  check(v >= 1e-9, 'Power in watts must be above zero.', field);
  return db(v) + 30;
};
export const gainUnit = () =>
  f.choice({
    label: 'Gain reference',
    default: 'dbi',
    options: { dbi: 'dBi (isotropic)', dbd: 'dBd (dipole)' },
  });
export const gainFollow = { gainRef: { dbd: { unit: 'dBd' } } };
