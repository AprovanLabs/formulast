import { check, f, type When } from 'formulast';

export const C_KMS = 299792.458;
export const AU_KM = 149597870.7;
export const ARCSEC = 648000 / Math.PI; // arcseconds per radian
export const LY_PER_PC = (ARCSEC * AU_KM) / (C_KMS * 365.25 * 86400);
export const R_SUN_KM = 695700;
export const R_EARTH_KM = 6378.1;
export const R_JUP_KM = 71492;
export const GM_SUN = 1.3271244e20; // m³/s²

export const IAU = {
  title: 'IAU 2015 Resolution B3, nominal solar and planetary conversion constants',
  url: 'https://arxiv.org/abs/1510.07674',
};
export const astronomy = (page: string, name: string) => {
  const [ch, sec] = page.split('-');
  return {
    title: `OpenStax Astronomy 2e, ${ch}.${sec} ${name}`,
    url: `https://openstax.org/books/astronomy-2e/pages/${page}`,
  };
};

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
