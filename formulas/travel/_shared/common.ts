import { f } from 'formulast';

export const KM_PER_MILE = 1.609344;
export const L_PER_GALLON = 3.785411784;

export const system = f.choice({
  label: 'Units',
  default: 'us',
  options: { us: 'Miles and US gallons', metric: 'Kilometers and liters' },
});

/** Changes to a field written in US units, for when metric units are chosen. */
export const metric = (change: { label?: string; unit?: string; default?: number }) => ({
  units: { metric: change },
});
export const inMiles = { unit: 'mi', follows: metric({ unit: 'km' }) };
export const inGallons = { unit: 'gal', follows: metric({ unit: 'L' }) };
export const inMpg = { unit: 'mpg', follows: metric({ unit: 'L/100 km' }) };

export const economy = f.number({
  label: 'Fuel economy',
  min: 0.5,
  max: 500,
  ...inMpg,
});

export const fuelPrice = f.money({
  label: 'Fuel price per gallon',
  follows: metric({ label: 'Fuel price per liter' }),
  min: 0,
  max: 1000,
  step: 0.05,
});

/** Fuel burned over a distance, in the units of the chosen system. */
export const fuelFor = (units: 'us' | 'metric', distance: number, econ: number) =>
  units === 'us' ? distance / econ : (distance * econ) / 100;

/** "3 h 25 min" */
export function duration(minutes: number) {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r} min` : `${h} h`;
}
