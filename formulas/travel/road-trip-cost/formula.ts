import { defineFormula, f } from 'formulast';
import { duration, economy, fuelFor, fuelPrice, fuelUnit, system } from '../_shared/common';

export default defineFormula({
  title: 'Road trip cost',
  summary:
    'Estimates fuel, tolls, and other costs for a drive, split among travelers, with driving time.',
  about:
    'Enter the one-way distance and your car’s fuel economy. Real consumption on the highway, with a full load, or in the mountains can differ from the official rating. Driving time uses one average speed and leaves out stops, so treat it as a lower bound.',
  tags: [
    'road trip',
    'gas cost',
    'fuel cost',
    'trip cost',
    'driving',
    'petrol',
    'carpool',
    'travel budget',
    'how much will gas cost',
  ],
  equation:
    'fuel = distance ÷ mpg, or distance × L/100 km ÷ 100\ntotal = fuel × price + tolls + other costs\ntime = distance ÷ average speed',
  inputs: {
    units: system,
    distance: f.number({
      label: 'One-way distance',
      min: 0,
      max: 100000,
      help: 'In miles or kilometers.',
    }),
    roundTrip: f.boolean({ label: 'Round trip', default: true }),
    economy,
    price: fuelPrice,
    travelers: f.integer({ label: 'People sharing the cost', min: 1, max: 100, default: 1 }),
    extras: f.money({
      label: 'Tolls, parking, and other costs',
      min: 0,
      max: 1e7,
      default: 0,
      help: 'For the whole trip.',
    }),
    speed: f.optional(
      f.number({
        label: 'Average speed',
        min: 5,
        max: 300,
        advanced: true,
        help: 'In mph or km/h. Leave blank for 60 mph or 100 km/h.',
      }),
    ),
  },
  outputs: {
    total: f.money({ label: 'Total trip cost' }),
    perPerson: f.money({ label: 'Cost per person' }),
    fuelCost: f.money({ label: 'Fuel cost' }),
    fuel: f.number({ label: 'Fuel needed', decimals: 1 }),
    fuelUnits: f.text({ label: 'Fuel measured in' }),
    totalDistance: f.number({ label: 'Total distance' }),
    costPerDistance: f.money({ label: 'Cost per mile or km', decimals: 3 }),
    drivingTime: f.text({ label: 'Driving time' }),
    drivingHours: f.number({ label: 'Driving hours', unit: 'h', decimals: 2 }),
  },
  compute: ({ units, distance, roundTrip, economy, price, travelers, extras, speed }) => {
    const totalDistance = distance * (roundTrip ? 2 : 1);
    const fuel = fuelFor(units, totalDistance, economy);
    const fuelCost = fuel * price;
    const total = fuelCost + extras;
    const drivingHours = totalDistance / (speed ?? (units === 'us' ? 60 : 100));
    return {
      total,
      perPerson: total / travelers,
      fuelCost,
      fuel,
      fuelUnits: fuelUnit(units),
      totalDistance,
      costPerDistance: totalDistance > 0 ? total / totalDistance : 0,
      drivingTime: duration(drivingHours * 60),
      drivingHours,
    };
  },
  examples: [
    {
      title: 'Weekend getaway',
      inputs: { distance: 300, economy: 30, price: 3.5, travelers: 3, extras: 20 },
      outputs: {
        fuel: 20,
        fuelCost: 70,
        total: 90,
        perPerson: 30,
        drivingTime: '10 h',
        costPerDistance: 0.15,
      },
    },
    {
      title: 'One way in metric',
      inputs: {
        units: 'metric',
        distance: 450,
        roundTrip: false,
        economy: 6.5,
        price: 1.8,
        speed: 90,
      },
      outputs: { fuel: 29.25, fuelCost: 52.65, drivingTime: '5 h', fuelUnits: 'L' },
    },
    {
      title: 'Default metric speed',
      inputs: { units: 'metric', distance: 450, roundTrip: false, economy: 6.5, price: 1.8 },
      outputs: { drivingHours: 4.5, drivingTime: '4 h 30 min' },
    },
  ],
});
