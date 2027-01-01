import { check, type Field, f, gcd, type Source, type When } from 'formulast';

export type Units = 'imperial' | 'metric';

export const MM_PER_IN = 25.4;

export const unitsInput = (imperial = 'in', metric = 'mm') =>
  f.choice({
    label: 'Units',
    options: { imperial: `Imperial (${imperial})`, metric: `Metric (${metric})` },
    default: 'imperial',
  });

/** Bounds and an optional default in one unit system: [min, max, default?]. */
type Range = [number, number] | [number, number, number];

interface Extra {
  help?: string;
  when?: When;
  advanced?: boolean;
  /** Unit names in imperial and metric. Defaults to in and mm. */
  in?: [string, string];
}

/** A number input whose unit, bounds, and default follow `units`. */
export function sized(label: string, imperial: Range, metric: Range, extra: Extra = {}) {
  const { in: [us, si] = ['in', 'mm'], ...rest } = extra;
  const [min, max, def] = imperial;
  const [mmin, mmax, mdef] = metric;
  return f.number({
    label,
    unit: us,
    min,
    max,
    default: def,
    ...rest,
    follows: {
      units: {
        metric: {
          unit: si,
          min: mmin,
          max: mmax,
          ...(mdef === undefined ? {} : { default: mdef }),
        },
      },
    },
  });
}

/** Like `sized`, but may be left out. */
export const maybe = (
  label: string,
  imperial: [number, number],
  metric: [number, number],
  extra: Extra = {},
): Field<number | null> => f.optional(sized(label, imperial, metric, extra));

/** A number output whose unit follows `units`. */
export const sizedOut = (
  label: string,
  { help, in: [us, si] = ['in', 'mm'] }: { help?: string; in?: [string, string] } = {},
) => f.number({ label, unit: us, help, follows: { units: { metric: { unit: si } } } });

export const maybeOut = (label: string, extra: { help?: string; in?: [string, string] } = {}) =>
  f.optional(sizedOut(label, extra));

export const angleOut = (label: string, help?: string) =>
  f.number({ label, unit: '°', decimals: 2, help });

/** The value of an input that this mode needs. */
export function need(v: number | null, field: string, what: string): number {
  check(v !== null, `Enter the ${what}.`, field);
  return v;
}

const dust = (x: number) => 1e-9 * Math.max(1, Math.abs(x));
/** Rounds up, forgiving floating-point dust. */
export const up = (x: number) => Math.ceil(x - dust(x)) + 0;
/** Rounds down, forgiving floating-point dust. */
export const down = (x: number) => Math.floor(x + dust(x)) + 0;

/** Inches to the nearest 1/`den`, such as 2 3/8″. */
export function fraction(inches: number, den = 32): string {
  const n = Math.round(Math.abs(inches) * den);
  const whole = Math.floor(n / den);
  const part = n % den;
  const sign = inches < 0 && n > 0 ? '-' : '';
  if (!part) return `${sign}${whole}″`;
  const g = gcd(part, den);
  return `${sign}${whole ? `${whole} ` : ''}${part / g}/${den / g}″`;
}

/** A tape-measure reading in inches, or null in metric. */
export const tape = (units: Units, v: number, den = 32) =>
  units === 'imperial' ? fraction(v, den) : null;

export const tapeOut = (label: string, den = 32) =>
  f.optional(f.text({ label: `${label} (nearest 1/${den} in)` }));

export const handbook = (part: string): Source => ({
  title: `USDA Forest Products Laboratory, Wood Handbook (FPL-GTR-282, 2021), ${part}`,
  url: 'https://research.fs.usda.gov/treesearch/62200',
});
