import { f, formatNumber, gcd } from 'formulast';

export const FT = 0.3048;
export const IN = 0.0254;
export const SQFT = FT * FT;
export const CUFT = FT ** 3;
export const CUYD = 27 * CUFT;
export const GAL = 3.785411784; // liters
export const LB = 0.45359237;

export type Units = 'metric' | 'imperial';

export const unitsInput = (metric = 'm', imperial = 'ft') =>
  f.choice({
    label: 'Units',
    default: 'metric',
    options: { metric: `Metric (${metric})`, imperial: `US (${imperial})` },
  });

/** A length input whose unit follows the unit choice. */
export const dim = (
  label: string,
  metric: string,
  imperial: string,
  min = 0.01,
  max = 10000,
  help = '',
) => f.number({ label, min, max, help: `In ${metric} or ${imperial}.${help ? ` ${help}` : ''}` });

/** An optional size that falls back to a typical value for the chosen units. */
export const sized = (
  label: string,
  metric: string,
  imperial: string,
  m: number,
  i: number,
  min = 0,
  max = 100000,
  advanced?: boolean,
) =>
  f.optional(
    f.number({
      label,
      min,
      max,
      advanced,
      help: `In ${metric} or ${imperial}. Blank uses ${m} ${metric} or ${i} ${imperial}.`,
    }),
  );

/** Converts inputs in the chosen system to meters. */
export function scale(units: Units) {
  const us = units === 'imperial';
  return {
    us,
    /** m or ft */
    long: (v: number) => (us ? v * FT : v),
    /** cm or in */
    mid: (v: number) => (us ? v * IN : v / 100),
    /** mm or in */
    small: (v: number) => (us ? v * IN : v / 1000),
    /** m² or ft² */
    area: (v: number) => (us ? v * SQFT : v),
    pick: (v: number | null, metric: number, imperial: number) => v ?? (us ? imperial : metric),
  };
}

/** Rounds up, forgiving floating-point dust. */
export const up = (x: number) => Math.max(0, Math.ceil(x - 1e-9 * Math.max(1, Math.abs(x))));
export const down = (x: number) => Math.floor(x + 1e-9 * Math.max(1, Math.abs(x)));

export const waste = (d = 10, help = 'Extra for cuts, breakage, and mistakes.') =>
  f.percent({ label: 'Waste allowance', min: 0, max: 100, default: d, help });

export const price = (label: string) =>
  f.optional(
    f.money({ label, min: 0, max: 1e7, advanced: true, help: 'Optional. Adds a cost estimate.' }),
  );
export const cost = f.optional(f.money({ label: 'Estimated cost' }));
export const costOf = (each: number | null, n: number) => (each === null ? null : each * n);

export const areaOut = {
  areaM2: f.number({ label: 'Area', unit: 'm²', decimals: 2 }),
  areaFt2: f.number({ label: 'Area in square feet', unit: 'ft²', decimals: 1 }),
};
export const areas = (m2: number) => ({ areaM2: m2, areaFt2: m2 / SQFT });

/** Inches to the nearest sixteenth, such as 7 3/8″. */
export function fraction(inches: number): string {
  const n = Math.round(inches * 16);
  const whole = Math.floor(n / 16);
  const part = n % 16;
  if (!part) return `${whole}″`;
  const g = gcd(part, 16);
  return `${whole ? `${whole} ` : ''}${part / g}/${16 / g}″`;
}

/** A length written in the chosen system. */
export function lengthText(m: number, units: Units, small = false): string {
  if (units === 'metric')
    return small || m < 1
      ? `${formatNumber(m * 1000, { decimals: 0 })} mm`
      : `${formatNumber(m, { decimals: 2 })} m`;
  const inches = m / IN;
  if (small || inches < 24) return fraction(inches);
  const n = Math.round(inches * 16);
  const ft = Math.floor(n / 192);
  return `${ft}′ ${fraction((n % 192) / 16)}`;
}
