import { defineFormula } from 'formulast';
import {
  allUnits,
  everyUnit,
  MILE,
  NIST,
  UK_GALLON,
  US_GALLON,
  unitInputs,
  unitOutputs,
} from '../_shared/convert';

const KM_PER_MILE = MILE / 1000;
// [name, symbol, km per liter in one unit, or for consumption units the km/L × value constant]
const UNITS = {
  mpg: ['US miles per gallon', 'mpg US', KM_PER_MILE / (US_GALLON * 1000), false],
  l100km: ['Liters per 100 km', 'L/100 km', 100, true],
  kml: ['Kilometers per liter', 'km/L', 1, false],
  ukmpg: ['Imperial miles per gallon', 'mpg UK', KM_PER_MILE / (UK_GALLON * 1000), false],
  mil: ['Miles per liter', 'mi/L', KM_PER_MILE, false],
  l10km: ['Liters per 10 km', 'L/10 km', 10, true],
  gal100mi: [
    'US gallons per 100 miles',
    'gal/100 mi',
    (100 * KM_PER_MILE) / (US_GALLON * 1000),
    true,
  ],
} as const;
type U = keyof typeof UNITS;

export default defineFormula({
  title: 'Fuel economy converter',
  summary: 'Converts fuel economy between US and UK miles per gallon, L/100 km, and km per liter.',
  about:
    'Some units measure distance per fuel, where higher is better, and others measure fuel per distance, where lower is better. Moving between the two kinds takes a reciprocal, so the value must be above zero. The imperial gallon used in the UK is about 20% larger than the US gallon, which makes UK mpg figures higher for the same car. Liters per 10 km is the “liter per mil” used in Sweden and Norway.',
  tags: [
    'fuel economy',
    'mpg to l/100km',
    'l/100km to mpg',
    'fuel consumption',
    'km/l',
    'gas mileage',
    'miles per gallon',
    'imperial mpg',
    'what is this mpg in l/100km',
  ],
  equation: 'L/100 km = 235.215 ÷ US mpg\nL/100 km = 282.481 ÷ UK mpg\nL/100 km = 100 ÷ km/L',
  sources: [NIST],
  inputs: unitInputs<U>(UNITS, 'Fuel economy', 0.001, 1e6),
  outputs: { ...unitOutputs, all: allUnits },
  compute: ({ value, from, to }) => {
    const [, , k, inverse] = UNITS[from];
    const kml = inverse ? k / value : value * k;
    const into = (u: U) =>
      u === from ? value : UNITS[u][3] ? UNITS[u][2] / kml : kml / UNITS[u][2];
    return { result: into(to), unit: UNITS[to][1], all: everyUnit<U>(UNITS, into) };
  },
  examples: [
    {
      title: 'A family car in L/100 km',
      inputs: { value: 30, from: 'mpg', to: 'l100km' },
      outputs: { result: 7.8405 },
      tolerance: 0.0001,
    },
    {
      title: 'L/100 km to US mpg',
      inputs: { value: 6, from: 'l100km', to: 'mpg' },
      outputs: { result: 39.2025 },
      tolerance: 0.0002,
    },
    {
      title: 'UK mpg to L/100 km',
      inputs: { value: 50, from: 'ukmpg', to: 'l100km' },
      outputs: { result: 5.64962 },
      tolerance: 0.00002,
    },
    {
      title: 'US mpg to km/L',
      inputs: { value: 10, from: 'mpg', to: 'kml' },
      outputs: { result: 4.251437 },
      tolerance: 0.000005,
    },
    {
      title: 'US gallons per 100 miles',
      inputs: { value: 25, from: 'mpg', to: 'gal100mi' },
      outputs: { result: 4 },
    },
  ],
});
