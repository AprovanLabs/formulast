import { type Change, f, type When } from 'formulast';

export type Units = 'imperial' | 'metric';

export const MM_PER_IN = 25.4;
export const KG_PER_LB = 0.45359237;

export const unitsInput = (start: Units = 'imperial', when?: When) =>
  f.choice({
    label: 'Units',
    options: { imperial: 'Inches', metric: 'Millimeters' },
    default: start,
    when,
  });

interface Extra {
  help?: string;
  advanced?: boolean;
  when?: When;
}

/** A length entered in inches or, when `units` is metric, in millimeters. */
export const length = (
  label: string,
  inches: [min: number, max: number, start?: number],
  mm: [min: number, max: number, start?: number],
  extra: Extra = {},
) => {
  const metric: Change<number> = { unit: 'mm', min: mm[0], max: mm[1] };
  if (mm[2] !== undefined) metric.default = mm[2];
  return f.number({
    label,
    unit: 'in',
    min: inches[0],
    max: inches[1],
    default: inches[2],
    follows: { units: { metric } },
    ...extra,
  });
};

/** A length result in the chosen units. */
export const lengthOut = (label: string, decimals = 3, help?: string) =>
  f.number({
    label,
    unit: 'in',
    decimals,
    help,
    follows: { units: { metric: { unit: 'mm', decimals: Math.max(0, decimals - 1) } } },
  });

export const toInches = (v: number, u: Units) => (u === 'metric' ? v / MM_PER_IN : v);
export const fromInches = (v: number, u: Units) => (u === 'metric' ? v * MM_PER_IN : v);

const dust = (x: number) => 1e-9 * Math.max(1, Math.abs(x));
/** Rounds up, forgiving floating-point dust. */
export const up = (x: number) => Math.max(0, Math.ceil(x - dust(x)));
export const down = (x: number) => Math.floor(x + dust(x));
