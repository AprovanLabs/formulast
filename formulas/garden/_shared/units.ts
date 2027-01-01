import { f, formatNumber, round } from 'formulast';

export const L_PER_CUFT = 28.316846592;
export const L_PER_GAL = 3.785411784;
export const KG_PER_LB = 0.45359237;

export const unitSystem = (metric: string, imperial: string) =>
  f.choice({
    label: 'Units',
    default: 'metric',
    options: { metric: `Metric (${metric})`, imperial: `Imperial (${imperial})` },
  });

/** Whole counts, forgiving floating-point noise. */
export const up = (x: number) => Math.ceil(x - 1e-9);
export const down = (x: number) => Math.floor(x + 1e-9);

/** A rounded number with its unit, such as "12.5 kg". */
export const qty = (x: number, unit: string, places = 1) =>
  `${formatNumber(round(x, places))} ${unit}`;

/** Minutes as "2 h 15 min". */
export function span(minutes: number) {
  const t = Math.round(minutes);
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** A unit that follows the `units` choice. */
export const unitOf = (metric: string, imperial: string) => ({
  unit: metric,
  follows: { units: { imperial: { unit: imperial } } },
});
