import { type Change, check, f, type When } from 'formulast';

export const MM_PER_IN = 25.4;
export const KG_PER_LB = 0.45359237;
export const M_PER_FT = 0.3048;
export const KN_PER_TONNE = 9.80665;
export const KN_PER_US_TON = 8.896443230521;
export const MPA_PER_KSI = 6.894757293168;
export const KW_PER_HP = 0.74569987158227;

export type Units = 'metric' | 'us';

export const unitsField = (metric = 'Metric (mm)', us = 'US (in)') =>
  f.choice({ label: 'Units', options: { metric, us }, default: 'metric' });

/** Changes applied when US units are chosen. */
export const inUs = (change: Change<number>) => ({ units: { us: change } });

type Extra = { default?: number; us?: number; help?: string; when?: When; advanced?: boolean };

/**
 * A number input in metric units that switches to US units. Bounds span both systems, so
 * switching never strands a value already typed.
 */
export function measure(
  label: string,
  [metric, us, per]: [string, string, number],
  min: number,
  max: number,
  { us: usDefault, ...extra }: Extra = {},
) {
  return f.number({
    label,
    unit: metric,
    min: per > 1 ? Number((min / per).toPrecision(1)) : min,
    max: per < 1 ? Number((max / per).toPrecision(1)) : max,
    ...extra,
    follows: inUs({ unit: us, ...(usDefault === undefined ? {} : { default: usDefault }) }),
  });
}

export const MM: [string, string, number] = ['mm', 'in', MM_PER_IN];

/** A length in mm or inches. */
export const length = (label: string, min: number, max: number, extra?: Extra) =>
  measure(label, MM, min, max, extra);

/** A result in metric or US units. */
export function result(
  label: string,
  metric: string,
  us: string,
  decimals?: number,
  usDecimals = decimals,
  help?: string,
) {
  return f.number({
    label,
    unit: metric,
    decimals,
    help,
    follows: inUs({ unit: us, ...(usDecimals === undefined ? {} : { decimals: usDecimals }) }),
  });
}

/** A length result in mm or inches. */
export const lengthOut = (label: string, decimals = 2, help?: string) =>
  result(label, 'mm', 'in', decimals, decimals + 1, help);

/** A price in dollars per unit of weight, time, or volume. */
export const price = (
  label: string,
  metric: string,
  us: string,
  metricDefault: number,
  usDefault: number,
  extra: { help?: string; when?: When; advanced?: boolean } = {},
) =>
  f.money({
    label: `${label} per ${metric}`,
    min: 0,
    max: 100000,
    default: metricDefault,
    ...extra,
    follows: inUs({ label: `${label} per ${us}`, default: usDefault }),
  });

/** Reads a value that is required only while its input is shown. */
export function need(v: number | null, name: string, label: string): number {
  check(v !== null, `Enter the ${label}.`, name);
  return v;
}

/** Refuses unless exactly `count` of the values are given. */
export function given(count: number, values: (number | null)[], message: string) {
  check(values.filter((v) => v !== null).length === count, message);
}

/** Drops floating-point dust around zero. */
export const clean = (x: number) => (Math.abs(x) < 1e-10 ? 0 : x);

export const PRESS_CAUTION =
  'An estimate only. Check the rated capacity of the machine and of the tooling, including limits per length, before running the job.';
