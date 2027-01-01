export const G_PER_OZ = 28.349523125;
export const G_PER_LB = 453.59237;
export const ML_PER_CUP = 236.5882365;
export const ML_PER_FLOZ = 29.5735295625;
export const ML_PER_TSP = 4.92892159375;
export const ML_PER_TBSP = 14.78676478125;

/** Minutes as "2 h 15 min". */
export function span(minutes: number) {
  const t = Math.round(minutes);
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** A unit that depends on the choice input `by`. The first case is the field's own. */
export function unitBy(by: string, units: Record<string, string>) {
  const [[, unit], ...rest] = Object.entries(units);
  const cases: Record<string, { unit: string }> = {};
  for (const [k, u] of rest) if (u !== unit) cases[k] = { unit: u };
  return { unit, follows: { [by]: cases } };
}
