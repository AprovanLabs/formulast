import { type Change, type Follows, f, type When } from 'formulast';

export const CM_PER_IN = 2.54;
export const KG_PER_LB = 0.45359237;
export const M3_PER_FT3 = 0.028316846592;
export const KG_M3_PER_LB_FT3 = KG_PER_LB / M3_PER_FT3;

export type Units = 'metric' | 'us';

/** The unit choice. The first system named is the default. */
export const unitsInput = (first: Units = 'metric', metric = 'cm, kg', us = 'in, lb') =>
  f.choice<Units>({
    label: 'Units',
    default: first,
    options: { metric: `Metric (${metric})`, us: `US (${us})` },
  });

/** Unit settings for a field in a formula whose default system is `first`. */
export function byUnits(first: Units) {
  const other: Units = first === 'us' ? 'metric' : 'us';
  const pick = <T>(metric: T, us: T): [T, T] => (first === 'us' ? [us, metric] : [metric, us]);
  const follow = (change: Change<number>): Follows<number> => ({ units: { [other]: change } });
  const unit = (metric: string, us: string) => {
    const [a, b] = pick(metric, us);
    return { unit: a, follows: follow({ unit: b }) };
  };
  return {
    unit,
    /** A required measurement. */
    size: (label: string, metric: string, us: string, min = 0.1, max = 10000, help?: string) =>
      f.number({ label, ...unit(metric, us), min, max, help }),
    /** A measurement with a typical value in each system. */
    preset: (
      label: string,
      metric: [string, number],
      us: [string, number],
      o: { min?: number; max?: number; help?: string; advanced?: boolean; when?: When } = {},
    ) => {
      const [a, b] = pick(metric, us);
      return f.number({
        label,
        help: o.help,
        unit: a[0],
        min: o.min ?? 0,
        max: o.max ?? 100000,
        default: a[1],
        advanced: o.advanced,
        when: o.when,
        follows: follow({ unit: b[0], default: b[1] }),
      });
    },
    /** A measured result. */
    out: (label: string, metric: string, us: string, decimals = 2, help?: string) =>
      f.number({ label, ...unit(metric, us), decimals, help }),
  };
}

/** Converts between the chosen system and centimeters and kilograms. */
export function conv(units: Units) {
  const len = units === 'us' ? CM_PER_IN : 1;
  const mass = units === 'us' ? KG_PER_LB : 1;
  return {
    cm: (v: number) => v * len,
    kg: (v: number) => v * mass,
    len: (cm: number) => cm / len,
    mass: (kg: number) => kg / mass,
  };
}

/** Whole numbers, forgiving floating-point dust. */
export const up = (x: number) => Math.max(0, Math.ceil(x - 1e-9 * Math.max(1, Math.abs(x))));
export const down = (x: number) => Math.max(0, Math.floor(x + 1e-9 * Math.max(1, Math.abs(x))));

export const MAX_MONEY = 1e11;
export const money = (label: string, help?: string) =>
  f.money({ label, help, min: 0, max: MAX_MONEY });
export const extra = (label: string, help?: string, advanced?: boolean) =>
  f.money({ label, help, min: 0, max: MAX_MONEY, default: 0, advanced });
