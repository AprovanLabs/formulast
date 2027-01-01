import { check, defineFormula, f, sum } from 'formulast';
import { KM_PER_MILE, L_PER_GALLON } from '../_shared/common';

export default defineFormula({
  title: 'What is my car’s real fuel economy?',
  summary: 'Measures actual fuel economy from a log of fill-ups and odometer readings.',
  about:
    'Fill the tank completely, note the odometer, and then record each later fill-up. The fuel added at each stop is what the car burned since the previous one, so the amount on the first row is ignored. The overall figure divides total distance by total fuel, which weights long stretches properly. Several fill-ups give a steadier answer than one.',
  tags: [
    'fuel consumption',
    'mpg',
    'gas mileage',
    'l/100km',
    'fuel economy',
    'fill up',
    'odometer',
    'miles per gallon',
  ],
  equation: 'mpg = miles driven ÷ gallons added\nL/100 km = liters added ÷ km driven × 100',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'us',
      options: { us: 'Miles and US gallons', metric: 'Kilometers and liters' },
    }),
    fillUps: f.table({
      label: 'Fill-ups, oldest first',
      min: 2,
      max: 100,
      help: 'The first row only sets the starting odometer. Its fuel and cost are ignored.',
      columns: {
        odometer: f.number({ label: 'Odometer', min: 0, max: 1e7 }),
        fuel: f.number({ label: 'Fuel added', min: 0, max: 10000 }),
        cost: f.money({ label: 'Cost', min: 0, max: 1e6 }),
      },
    }),
  },
  outputs: {
    economy: f.number({
      label: 'Average fuel economy',
      decimals: 1,
      help: 'In mpg for US units, or L/100 km for metric.',
    }),
    mpg: f.number({ label: 'Miles per US gallon', unit: 'mpg', decimals: 1 }),
    l100km: f.number({ label: 'Liters per 100 km', unit: 'L/100 km', decimals: 2 }),
    kml: f.number({ label: 'Kilometers per liter', unit: 'km/L', decimals: 2 }),
    distance: f.number({ label: 'Distance covered', help: 'In the odometer’s unit.' }),
    fuelUsed: f.number({ label: 'Fuel used', decimals: 1, help: 'In the unit of the fill-ups.' }),
    spent: f.money({ label: 'Spent on fuel' }),
    costPerDistance: f.money({ label: 'Fuel cost per mile or km', decimals: 3 }),
    tanks: f.table({
      label: 'Each tank',
      columns: {
        tank: f.integer({ label: 'Tank' }),
        distance: f.number({ label: 'Distance' }),
        economy: f.number({ label: 'Economy', decimals: 1 }),
      },
    }),
  },
  chart: { type: 'bar', table: 'tanks', x: 'tank', y: ['economy'], title: 'Fuel economy by tank' },
  compute: ({ units, fillUps }) => {
    const us = units === 'us';
    const rate = (d: number, v: number) => (us ? d / v : (v / d) * 100);
    const tanks = fillUps.slice(1).map((r, i) => {
      const distance = r.odometer - fillUps[i].odometer;
      check(
        distance >= 0.1,
        `Row ${i + 2}: the odometer must be higher than on the row before.`,
        'fillUps',
      );
      check(r.fuel >= 0.01, `Row ${i + 2}: enter the fuel added.`, 'fillUps');
      return { tank: i + 1, distance, economy: rate(distance, r.fuel) };
    });
    const distance = sum(tanks.map((t) => t.distance));
    const fuelUsed = sum(fillUps.slice(1).map((r) => r.fuel));
    const spent = sum(fillUps.slice(1).map((r) => r.cost));
    const kml = us ? (distance * KM_PER_MILE) / (fuelUsed * L_PER_GALLON) : distance / fuelUsed;
    return {
      economy: rate(distance, fuelUsed),
      mpg: (kml * L_PER_GALLON) / KM_PER_MILE,
      l100km: 100 / kml,
      kml,
      distance,
      fuelUsed,
      spent,
      costPerDistance: spent / distance,
      tanks,
    };
  },
  examples: [
    {
      title: 'Three tanks in miles',
      inputs: {
        fillUps: [
          { odometer: 42000, fuel: 0, cost: 0 },
          { odometer: 42300, fuel: 10, cost: 35 },
          { odometer: 42660, fuel: 12, cost: 42 },
          { odometer: 42900, fuel: 10, cost: 35 },
        ],
      },
      outputs: {
        economy: 28.125,
        distance: 900,
        fuelUsed: 32,
        spent: 112,
        l100km: 8.3632,
        tanks: [{ economy: 30 }, { economy: 30 }, { economy: 24 }],
      },
      tolerance: 0.0001,
    },
    {
      title: 'One tank in kilometers',
      inputs: {
        units: 'metric',
        fillUps: [
          { odometer: 10000, fuel: 40, cost: 70 },
          { odometer: 10600, fuel: 36, cost: 63 },
        ],
      },
      outputs: { economy: 6, kml: 16.666667, mpg: 39.2024, spent: 63, costPerDistance: 0.105 },
      tolerance: 0.0002,
    },
  ],
  refusals: [
    {
      inputs: {
        fillUps: [
          { odometer: 500, fuel: 0, cost: 0 },
          { odometer: 400, fuel: 10, cost: 30 },
        ],
      },
      message: 'must be higher',
    },
  ],
});
