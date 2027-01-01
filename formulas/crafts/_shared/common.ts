import { check, type Field, f, type When } from 'formulast';

export type Units = 'imperial' | 'metric';

export const G_PER_OZ = 28.349523125;
export const MM_PER_IN = 25.4;
export const ML_PER_FLOZ = 29.5735295625;

/** One unit system's settings: unit, min, max, and an optional default. */
type Side = [unit: string, min: number, max: number, def?: number];
type Extra = { help?: string; when?: When; advanced?: boolean };

/** A unit switch and fields whose unit, bounds, and default follow it. */
export function unitSystem(first: Units, names: Record<Units, string>) {
  const other: Units = first === 'imperial' ? 'metric' : 'imperial';
  const label = (u: Units) => `${u === 'imperial' ? 'Imperial' : 'Metric'} (${names[u]})`;
  const input = f.choice<Units>({
    label: 'Units',
    options: { [first]: label(first), [other]: label(other) } as Record<Units, string>,
    default: first,
  });
  const num = (name: string, sides: Record<Units, Side>, extra: Extra = {}) => {
    const [unit, min, max, def] = sides[first];
    const [u2, min2, max2, def2] = sides[other];
    return f.number({
      label: name,
      unit,
      min,
      max,
      default: def,
      ...extra,
      follows: {
        units: {
          [other]: {
            unit: u2,
            min: min2,
            max: max2,
            ...(def2 === undefined ? {} : { default: def2 }),
          },
        },
      },
    });
  };
  const maybe = (name: string, sides: Record<Units, Side>, extra: Extra = {}) =>
    f.optional(num(name, sides, extra));
  const out = (
    name: string,
    sides: Record<Units, string>,
    extra: { help?: string; decimals?: number } = {},
  ) =>
    f.number({
      label: name,
      unit: sides[first],
      ...extra,
      follows: { units: { [other]: { unit: sides[other] } } },
    });
  const maybeOut = (
    name: string,
    sides: Record<Units, string>,
    extra: { help?: string; decimals?: number } = {},
  ): Field<number | null> => f.optional(out(name, sides, extra));
  return { input, num, maybe, out, maybeOut };
}

/** The value of an input this mode needs. */
export function need<T>(v: T | null, field: string, what: string): T {
  check(v !== null, `Enter the ${what}.`, field);
  return v;
}

/** Rounds down, forgiving floating-point dust. */
export const down = (x: number) => Math.floor(x + 1e-9 * Math.max(1, Math.abs(x))) + 0;

/** Labels of a table of choices, with a custom entry last. */
export function choices<K extends string>(
  table: Record<K, readonly [string, ...unknown[]]>,
  custom: string,
): Record<K | 'custom', string> {
  const out: Record<string, string> = {};
  for (const k of Object.keys(table) as K[]) out[k] = table[k][0];
  out.custom = custom;
  return out as Record<K | 'custom', string>;
}

/** Cross-section of round filament in mm². */
export const circleArea = (d: number) => (Math.PI * d * d) / 4;

export const filamentDiameter = (advanced = false) =>
  f.number({
    label: 'Filament diameter',
    unit: 'mm',
    min: 1,
    max: 5,
    default: 1.75,
    advanced: advanced || undefined,
    help: 'Usually 1.75 mm. Filament sold as 3 mm is often 2.85 mm.',
  });
