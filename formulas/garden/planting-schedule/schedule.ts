import { type Crop, isTender, type Method, OFFSETS } from './crops';

export type Span = [number, number];
export type Task = 'indoors' | 'transplant' | 'direct' | 'harvest';

export interface Plan {
  sow: Span | null;
  plant: Span;
  harvest: Span;
  trimmed: boolean;
}

/** Days to count back from the first fall frost for the latest outdoor planting. */
export const countBack = (days: number, harvest: number, fallFactor: number, tender: boolean) =>
  days + harvest + fallFactor + (tender ? 14 : 0);

/** Indoor sowing that has seedlings ready on day `ready`. */
export const sowFor = (ready: number, age: [number, number]): Span => [
  ready - Math.round(age[1] * 7),
  ready - Math.round(age[0] * 7),
];

export const springWindow = (crop: Crop, spring: number): Span => {
  const [lo, hi] = OFFSETS[crop.group];
  return [spring + lo * 7, spring + hi * 7];
};

function sowSpan(crop: Crop, method: Method, plant: Span): Span | null {
  if (method !== 'indoors') return null;
  const [a, b] = sowFor(plant[0], crop.age);
  // A single seedling age gives a window as long as the planting window.
  return a === b ? [a, a + (plant[1] - plant[0])] : [a, b];
}

export function springPlan(crop: Crop, method: Method, spring: number, fall: number): Plan | null {
  const [a, end] = springWindow(crop, spring);
  const b = Math.min(end, fall - crop.days);
  if (b < a) return null;
  const last = b + crop.days + crop.harvest;
  return {
    sow: sowSpan(crop, method, [a, b]),
    plant: [a, b],
    harvest: [a + crop.days, isTender(crop.group) ? Math.min(last, fall) : last],
    trimmed: b < end,
  };
}

export function latestPlanting(crop: Crop, fall: number, allow: number, fallFactor: number) {
  return (
    fall - countBack(crop.days, Math.min(allow, crop.harvest), fallFactor, isTender(crop.group))
  );
}

/** With `after`, the fall planting follows that spring planting of the same crop. */
export function fallPlan(
  crop: Crop,
  method: Method,
  spring: number,
  fall: number,
  allow: number,
  fallFactor: number,
  after?: Plan | null,
): Plan | null {
  const b = latestPlanting(crop, fall, allow, fallFactor);
  const earliest = after ? after.plant[1] + 1 : springWindow(crop, spring)[0];
  if (b < earliest) return null;
  const a = Math.max(b - 14, earliest);
  const grow = crop.days + fallFactor;
  const sow = sowSpan(crop, method, [a, b]);
  // Seedlings for the fall planting are started once the spring sowing is over.
  if (sow && after?.sow) sow[0] = Math.max(sow[0], after.sow[1] + 1);
  return {
    sow,
    plant: [a, b],
    harvest: [a + grow, b + grow + Math.min(allow, crop.harvest)],
    trimmed: a > b - 14,
  };
}
