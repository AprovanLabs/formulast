import { f } from 'formulast';

export const KM_PER_MILE = 1.609344;
export const L_PER_GALLON = 3.785411784;

export const system = f.choice({
  label: 'Units',
  default: 'us',
  options: { us: 'Miles and US gallons', metric: 'Kilometers and liters' },
});

export const economy = f.number({
  label: 'Fuel economy',
  min: 0.5,
  max: 500,
  help: 'Miles per gallon, or liters per 100 km with metric units.',
});

export const fuelPrice = f.money({
  label: 'Fuel price',
  min: 0,
  max: 1000,
  step: 0.05,
  help: 'Per gallon, or per liter with metric units.',
});

/** Fuel burned over a distance, in the units of the chosen system. */
export const fuelFor = (units: 'us' | 'metric', distance: number, econ: number) =>
  units === 'us' ? distance / econ : (distance * econ) / 100;

export const fuelUnit = (units: 'us' | 'metric') => (units === 'us' ? 'gal' : 'L');
export const distanceUnit = (units: 'us' | 'metric') => (units === 'us' ? 'mi' : 'km');

/** "3 h 25 min" */
export function duration(minutes: number) {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r} min` : `${h} h`;
}
