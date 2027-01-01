import { check, f, type When } from 'formulast';

export const SQFT_PER_ACRE = 43560;
export const M2_PER_ACRE = 4046.8564224;
export const KG_PER_LB = 0.45359237;
export const M_PER_FT = 0.3048;
export const L_PER_GAL = 3.785411784;
export const IN3_PER_GAL = 231;
/** One US bushel, in cubic feet. */
export const FT3_PER_BU = 2150.42 / 1728;

/** Whole units needed, ignoring floating-point noise. */
export const ceil = (x: number) => Math.ceil(x - Math.abs(x) * 1e-12 - 1e-12);
export const floor = (x: number) => Math.floor(x + Math.abs(x) * 1e-12 + 1e-12);

/** A value that only one branch of the form asks for. */
export function need<T>(v: T | null, label: string, field: string): T {
  check(v !== null, `Enter ${label}.`, field);
  return v;
}

export const units = () =>
  f.choice({
    label: 'Units',
    default: 'us',
    options: { us: 'US (acres, lb, ft)', metric: 'Metric (hectares, kg, m)' },
  });

interface Opts {
  label: string;
  min: number;
  max: number;
  default?: number;
  help?: string;
  step?: number;
  when?: When;
  advanced?: boolean;
}

/** Switches a unit when the `units` input is metric. */
export const metric = (unit: string, more: { label?: string; decimals?: number } = {}) => ({
  units: { metric: { unit, ...more } },
});

/** A number whose unit, and optionally range and default, follow the `units` input. */
export const measure = (
  us: string,
  metric: string,
  o: Opts,
  m: { min?: number; max?: number; default?: number; help?: string; label?: string } = {},
) =>
  f.number({
    ...o,
    unit: us,
    follows: { units: { metric: { unit: metric, ...m } } },
  });

/** A result whose unit follows the `units` input. */
export const result = (label: string, us: string, m: string, decimals = 1, help?: string) =>
  f.number({ label, unit: us, decimals, help, follows: metric(m) });

/** Saturation vapor pressure over water in kPa, FAO-56 equation 11. */
export const vaporPressure = (c: number) => 0.6108 * Math.exp((17.27 * c) / (c + 237.3));

/** Switches a label when the `units` input is metric. */
export const metricLabel = (label: string) => ({ units: { metric: { label } } });
