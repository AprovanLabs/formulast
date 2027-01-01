import { type Change, f, type When } from 'formulast';

export type Units = 'metric' | 'us';

/** Meters in one unit of each kind, metric first. */
const KINDS = {
  long: { metric: 'm', us: 'ft', m: 1, u: 0.3048 },
  small: { metric: 'mm', us: 'in', m: 0.001, u: 0.0254 },
  area: { metric: 'm²', us: 'ft²', m: 1, u: 0.3048 ** 2 },
  volume: { metric: 'm³', us: 'ft³', m: 1, u: 0.3048 ** 3 },
  box: { metric: 'L', us: 'ft³', m: 0.001, u: 0.3048 ** 3 },
  duct: { metric: 'cm²', us: 'in²', m: 1e-4, u: 0.0254 ** 2 },
  speed: { metric: 'm/s', us: 'ft/s', m: 1, u: 0.3048 },
} as const;
export type Kind = keyof typeof KINDS;

export const unitsInput = (metric = 'm', us = 'ft') =>
  f.choice({
    label: 'Units',
    options: { metric: `Metric (${metric})`, us: `US (${us})` },
    default: 'metric',
  });

/** Conversions between the chosen units and SI. */
export function scale(units: Units) {
  const k = (kind: Kind) => (units === 'us' ? KINDS[kind].u : KINDS[kind].m);
  return {
    /** From the chosen units to meters, square meters, or cubic meters. */
    si: (kind: Kind, v: number) => v * k(kind),
    /** From SI to the chosen units. */
    out: (kind: Kind, v: number) => v / k(kind),
    celsius: (v: number) => (units === 'us' ? ((v - 32) * 5) / 9 : v),
  };
}

type Bounds = [min: number, max: number, start?: number];
type Extra = { help?: string; advanced?: boolean; when?: When };

/** A number input in metric units that switches to US units with `units`. */
export function sized(label: string, kind: Kind, metric: Bounds, us: Bounds, extra: Extra = {}) {
  return f.number({
    label,
    unit: KINDS[kind].metric,
    min: metric[0],
    max: metric[1],
    default: metric[2],
    follows: { units: { us: { unit: KINDS[kind].us, min: us[0], max: us[1], default: us[2] } } },
    ...extra,
  });
}

/** A number output in the chosen units. */
export const sizedOut = (label: string, kind: Kind, decimals = 2, help?: string) =>
  f.number({
    label,
    unit: KINDS[kind].metric,
    decimals,
    help,
    follows: { units: { us: { unit: KINDS[kind].us } } },
  });

/** Speed of sound in dry air at 20 °C, in m/s. */
export const C20 = 343;

/** Speed of sound in dry air, in m/s. */
export const speedOfSound = (celsius: number) => 331.3 * Math.sqrt(1 + celsius / 273.15);

export function airTemperature(advanced = false) {
  const us: Change<number> = { unit: '°F', min: -40, max: 130, default: 68 };
  return f.number({
    label: 'Air temperature',
    unit: '°C',
    min: -40,
    max: 55,
    default: 20,
    advanced: advanced || undefined,
    follows: { units: { us } },
  });
}

export const SPEED_SOURCE = {
  title: 'Speed of sound in dry air against temperature (Wikipedia)',
  url: 'https://en.wikipedia.org/wiki/Speed_of_sound',
};

/** Rounds up, forgiving floating-point dust. */
export const up = (x: number) => Math.ceil(x - 1e-9 * Math.max(1, Math.abs(x)));
