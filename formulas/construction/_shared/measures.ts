import { check, type Field, f, formatNumber, gcd, type When } from 'formulast';

// Helpers for formulas that switch between metric and US units.

export const FT = 0.3048;
export const IN = 0.0254;
export const SQFT = FT * FT;
export const CUFT = FT ** 3;
export const CUYD = 27 * CUFT;
export const GAL = 3.785411784; // liters
export const LB = 0.45359237;
export const TON = 2000 * LB; // kg in a US short ton
export const BTU = 1055.05585262; // J
export const W_PER_BTUH = BTU / 3600;
export const PSI = 0.0689475729; // bar
/** Heat capacity of standard air, W·h/(m³·K): 0.018 BTU/(ft³·°F), or 1.08 BTU/h per cfm·°F. */
export const AIR = (0.018 * W_PER_BTUH * 1.8) / CUFT;

export type Units = 'metric' | 'imperial';

export const unitsInput = (metric = 'm', imperial = 'ft') =>
  f.choice({
    label: 'Units',
    default: 'metric',
    options: { metric: `Metric (${metric})`, imperial: `US (${imperial})` },
  });

interface Extra {
  help?: string;
  usHelp?: string;
  usLabel?: string;
  when?: When;
  advanced?: boolean;
  step?: number;
  decimals?: number;
}

/** One kind of quantity, with its unit in each system and the size of a US unit in metric. */
export interface Measure {
  metric: string;
  us: string;
  k: number;
  offset: number;
  /** Converts a value in the chosen units to metric. */
  si: (v: number, u: Units) => number;
  /** Converts a metric value to the chosen units. */
  show: (v: number, u: Units) => number;
  /** A required input. Bounds are metric; US bounds follow unless given. */
  need: (
    label: string,
    min: number,
    max: number,
    o?: Extra & { us?: [number, number] },
  ) => Field<number>;
  /** An input with a typical default in each system. */
  def: (
    label: string,
    metric: number,
    us: number,
    min: number,
    max: number,
    o?: Extra & { us?: [number, number] },
  ) => Field<number>;
  /** An optional input. */
  opt: (
    label: string,
    min: number,
    max: number,
    o?: Extra & { us?: [number, number] },
  ) => Field<number | null>;
  /** An output in the chosen units. */
  out: (label: string, decimals?: number, o?: Extra) => Field<number>;
  outOpt: (label: string, decimals?: number, o?: Extra) => Field<number | null>;
}

const nice = (x: number) => Number(x.toPrecision(3));

export function measure(metric: string, us: string, k: number, offset = 0): Measure {
  const input = (
    label: string,
    min: number,
    max: number,
    o: Extra & { us?: [number, number] },
    d?: [number, number],
  ) => {
    const [lo, hi] = o.us ?? [nice(min / k + offset), nice(max / k + offset)];
    return f.number({
      label,
      unit: metric,
      min,
      max,
      default: d?.[0],
      help: o.help,
      when: o.when,
      advanced: o.advanced,
      step: o.step,
      follows: {
        units: {
          imperial: {
            unit: us,
            min: lo,
            max: hi,
            ...(d ? { default: d[1] } : {}),
            ...(o.usLabel ? { label: o.usLabel } : {}),
            ...(o.usHelp ? { help: o.usHelp } : {}),
          },
        },
      },
    });
  };
  const out = (label: string, decimals?: number, o: Extra = {}) =>
    f.number({
      label,
      unit: metric,
      decimals,
      help: o.help,
      follows: {
        units: {
          imperial: {
            unit: us,
            ...(o.decimals !== undefined ? { decimals: o.decimals } : {}),
            ...(o.usLabel ? { label: o.usLabel } : {}),
            ...(o.usHelp ? { help: o.usHelp } : {}),
          },
        },
      },
    });
  return {
    metric,
    us,
    k,
    offset,
    si: (v, u) => (u === 'imperial' ? (v - offset) * k : v),
    show: (v, u) => (u === 'imperial' ? v / k + offset : v),
    need: (label, min, max, o = {}) => input(label, min, max, o),
    def: (label, m, i, min, max, o = {}) => input(label, min, max, o, [m, i]),
    opt: (label, min, max, o = {}) => f.optional(input(label, min, max, o)),
    out,
    outOpt: (label, decimals, o) => f.optional(out(label, decimals, o)),
  };
}

export const M = {
  m: measure('m', 'ft', FT),
  cm: measure('cm', 'in', 2.54),
  mm: measure('mm', 'in', 25.4),
  area: measure('m²', 'ft²', SQFT),
  vol: measure('m³', 'yd³', CUYD),
  vol3: measure('m³', 'ft³', CUFT),
  liters: measure('L', 'gal', GAL),
  flow: measure('L/min', 'gal/min', GAL),
  kg: measure('kg', 'lb', LB),
  tonnes: measure('t', 'US tons', TON / 1000),
  density: measure('kg/m³', 'lb/ft³', LB / CUFT),
  temp: measure('°C', '°F', 5 / 9, 32),
  delta: measure('°C', '°F', 5 / 9),
  bar: measure('bar', 'psi', PSI),
  air: measure('m³/h', 'cfm', CUFT * 60),
  heat: measure('W', 'BTU/h', W_PER_BTUH),
};

/** Requires a value that the form shows only in some cases. */
export function must(v: number | null, field: string, what: string): number {
  check(v !== null, `Enter the ${what}.`, field);
  return v;
}

/** Rounds up, forgiving floating-point dust. */
export const up = (x: number) => Math.max(0, Math.ceil(x - 1e-9 * Math.max(1, Math.abs(x))));
export const down = (x: number) => Math.floor(x + 1e-9 * Math.max(1, Math.abs(x)));

export const waste = (
  d = 10,
  help = 'Extra for cuts, breakage, and mistakes.',
  label = 'Waste allowance',
) => f.percent({ label, min: 0, max: 100, default: d, help });

export const price = (label: string, us?: string) =>
  f.optional(
    f.money({
      label,
      min: 0,
      max: 1e7,
      advanced: true,
      help: 'Optional. Adds a cost estimate.',
      follows: us ? { units: { imperial: { label: us } } } : undefined,
    }),
  );
export const cost = f.optional(f.money({ label: 'Estimated cost' }));
export const costOf = (each: number | null, n: number) => (each === null ? null : each * n);

/** Labels of a preset table. */
export const labels = <K extends string>(t: Record<K, readonly [string, ...unknown[]]>) =>
  Object.fromEntries(Object.entries(t).map(([k, v]) => [k, (v as [string])[0]])) as Record<
    K,
    string
  >;

/** Inches to the nearest sixteenth, such as 7 3/8″. */
export function fraction(inches: number): string {
  const n = Math.round(inches * 16);
  const whole = Math.floor(n / 16);
  const part = n % 16;
  if (!part) return `${whole}″`;
  const g = gcd(part, 16);
  return `${whole ? `${whole} ` : ''}${part / g}/${16 / g}″`;
}

/** A length in meters written in the chosen system. */
export function lengthText(m: number, u: Units, small = false): string {
  if (u === 'metric')
    return small || m < 1
      ? `${formatNumber(m * 1000, { decimals: 0 })} mm`
      : `${formatNumber(m, { decimals: 2 })} m`;
  const inches = m / IN;
  if (small || inches < 24) return fraction(inches);
  const n = Math.round(inches * 16);
  return `${Math.floor(n / 192)}′ ${fraction((n % 192) / 16)}`;
}
