import { type Change, f, formatNumber } from 'formulast';

export const KG_PER_LB = 0.45359237;
export const G_PER_OZ = 28.349523125;
export const L_PER_GAL = 3.785411784;
export const ML_PER_CUP = 236.5882365;

export const toF = (c: number) => (c * 9) / 5 + 32;
export const toC = (t: number) => ((t - 32) * 5) / 9;

export const unitsField = (metric: string, us: string) =>
  f.choice({
    label: 'Units',
    default: 'metric',
    options: { metric: `Metric (${metric})`, us: `US (${us})` },
  });

/** Changes for a field when US units are chosen. */
export const us = (unit: string, more: Change<number> = {}) => ({
  units: { us: { unit, ...more } },
});

/** A duration in seconds as "1 h 5 min", "4 min 20 s", or "45 s". */
export function duration(seconds: number) {
  const t = Math.round(seconds);
  const h = Math.floor(t / 3600);
  const m = Math.floor(t / 60) % 60;
  const s = t % 60;
  const parts = [h && `${formatNumber(h)} h`, m && `${m} min`, s && `${s} s`].filter(Boolean);
  return parts.join(' ') || '0 s';
}
