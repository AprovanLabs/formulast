import { check, f } from 'formulast';

export const FOOT = 0.3048;
export const LB = 0.45359237;
export const HP_KW = 0.7456998715822702;
export const MPH_PER_KT = 1852 / 1609.344;

export const BOWDITCH = {
  title: 'NGA, The American Practical Navigator (Bowditch)',
  url: 'https://msi.nga.mil/Publications/APN',
};
export const SPONBERG = {
  title: 'Eric W. Sponberg, The Design Ratios (2011)',
  url: 'https://www.ericwsponberg.com/wp-content/uploads/2021/09/THE-DESIGN-RATIOS.pdf',
};
export const NAVIGATING =
  'For study and rough planning. Navigate with current charts, official tide and weather predictions, and a proper lookout.';

export const unitsIn = (first: 'metric' | 'us' = 'metric', labels = ['Metric', 'US']) =>
  f.choice({ label: 'Units', options: { metric: labels[0], us: labels[1] }, default: first });

/** `follows` for a field whose other unit system is `us`. */
export const us = (
  unit: string,
  more: {
    min?: number;
    max?: number;
    default?: number;
    decimals?: number;
    label?: string;
    help?: string;
  } = {},
) => ({
  units: { us: { unit, ...more } },
});
/** `follows` for a field whose other unit system is `metric`. */
export const metric = (
  unit: string,
  more: { min?: number; max?: number; default?: number; decimals?: number } = {},
) => ({
  units: { metric: { unit, ...more } },
});

export const bearingIn = (label: string, help?: string) =>
  f.number({ label, unit: '°', min: 0, max: 360, help });

/** Drops rounding dust from trigonometry. */
export const clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);

/** A compass direction in [0, 360). */
export function compass(deg: number): number {
  const d = ((deg % 360) + 360) % 360;
  return d > 360 - 1e-9 ? 0 : clean(d);
}

/** "2 h 05 min" */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}

/** The value of an input that a `when` branch needs. */
export function need<T>(v: T | null, field: string, what: string): T {
  check(v !== null, `Enter ${what}.`, field);
  return v;
}
