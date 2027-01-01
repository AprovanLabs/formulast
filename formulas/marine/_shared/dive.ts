import { f } from 'formulast';
import { us } from './sea';

export const NOAA = {
  title: 'NOAA Diving Program, Diving Medical Technician Reference and Formulas',
  url: 'https://www.omao.noaa.gov/sites/default/files/documents/DMT%20Formula%20book%20111816.pdf',
};
export const DIVING =
  'For study only. Plan dives within your training, with a dive computer or tables and your instructor’s methods. This ignores decompression limits, altitude, and real-gas effects.';

export const diveUnits = () =>
  f.choice({
    label: 'Units',
    options: { metric: 'Meters, bar, liters', us: 'Feet, psi, cubic feet' },
    default: 'metric',
  });

/** Depth that adds one atmosphere: 10 m, or 33 ft of seawater. */
export const perAtm = (units: string) => (units === 'us' ? 33 : 10);
export const ata = (depth: number, units: string) => 1 + depth / perAtm(units);

export const depthUnit = { unit: 'm', follows: us('ft') };
export const pressureUnit = { unit: 'bar', follows: us('psi') };
export const volumeUnit = { unit: 'L', follows: us('ft³') };
export const flowUnit = { unit: 'L/min', follows: us('ft³/min') };

export const cylinderIn = () => ({
  cylinder: f.number({
    label: 'Cylinder size',
    help: 'Internal (water) volume. For a twin set, enter the total.',
    unit: 'L',
    min: 1,
    max: 60,
    default: 12,
    follows: us('ft³', {
      label: 'Cylinder rated capacity',
      help: 'Free gas at the rated pressure. An aluminum 80 is about 77.4 ft³. For a twin set, enter the total.',
      min: 5,
      max: 400,
      default: 77.4,
    }),
  }),
  rated: f.number({
    label: 'Cylinder rated pressure',
    unit: 'psi',
    min: 1000,
    max: 5000,
    default: 3000,
    when: { units: 'us' },
  }),
});

/** Free gas per unit of gauge pressure. */
export const perPressure = (i: { units: string; cylinder: number; rated: number }) =>
  i.units === 'us' ? i.cylinder / i.rated : i.cylinder;
