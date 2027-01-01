import { type Change, f, formatNumber, round } from 'formulast';

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;
export const M2_PER_FT2 = 0.09290304;
export const L_PER_FT3 = 28.316846592;
export const L_PER_GAL = 3.785411784;

export const unitsChoice = (metric: string, us: string, start: 'metric' | 'us' = 'metric') =>
  f.choice({
    label: 'Units',
    default: start,
    options: { metric: `Metric (${metric})`, us: `US (${us})` },
  });

/** Changes that apply when US units are chosen. */
export const inUs = (unit: string, more: Change<number> = {}) => ({
  units: { us: { unit, ...more } },
});

/** Rounds up to a whole count, forgiving floating-point noise. */
export const ceilCount = (x: number) => Math.ceil(x - 1e-9);

/** "741–1,377 kcal" */
export const span = (lo: number, hi: number, unit: string, places = 0) =>
  `${formatNumber(round(lo, places))}–${formatNumber(round(hi, places))} ${unit}`;
