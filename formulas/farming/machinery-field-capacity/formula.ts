import { defineFormula, f } from 'formulast';
import { measure, metricLabel, result, SQFT_PER_ACRE, units } from '../_shared/common';

export default defineFormula({
  title: 'Machinery field capacity',
  summary: 'Finds how much ground a field machine covers per hour and how long a field takes.',
  about:
    'Multiplies working width by travel speed, then scales down for field efficiency. Efficiency covers turning, overlap, filling hoppers, unloading, and small adjustments. Tillage often runs near 80%, planting and harvesting near 65 to 70%, and spraying near 65%. Road travel and major repairs are left out. Enter an hourly operating cost to turn the result into a cost per acre or hectare.',
  tags: [
    'field capacity',
    'acres per hour',
    'field efficiency',
    'machinery',
    'how long to plant a field',
    'tractor',
    'hectares per hour',
  ],
  equation:
    'acres/h = width (ft) × speed (mph) × efficiency ÷ 8.25\nha/h = width (m) × speed (km/h) × efficiency ÷ 10\nhours = area ÷ capacity',
  sources: [
    {
      title: 'Iowa State Ag Decision Maker A3-24: Estimating the Field Capacity of Farm Machines',
      url: 'https://www.extension.iastate.edu/AgDm/crops/pdf/a3-24.pdf',
    },
  ],
  inputs: {
    units: units(),
    width: measure('ft', 'm', { label: 'Working width', min: 0.5, max: 300 }),
    speed: measure('mph', 'km/h', { label: 'Travel speed', min: 0.5, max: 50 }),
    efficiency: f.percent({ label: 'Field efficiency', min: 10, max: 100, default: 80 }),
    area: measure('acres', 'ha', { label: 'Area to cover', min: 0.1, max: 1e6 }),
    dayLength: f.number({
      label: 'Field hours per day',
      unit: 'h',
      min: 0.5,
      max: 24,
      default: 10,
      advanced: true,
    }),
    hourly: f.optional(f.money({ label: 'Operating cost per hour', min: 0, max: 100000 })),
  },
  outputs: {
    capacity: result('Effective field capacity', 'acres/h', 'ha/h', 2),
    hours: f.number({ label: 'Time needed', unit: 'h', decimals: 1 }),
    days: f.number({ label: 'Working days', unit: 'days', decimals: 1 }),
    perDay: result('Area per day', 'acres', 'ha', 0),
    theoretical: result('Capacity with no delays', 'acres/h', 'ha/h', 2),
    costPerArea: f.optional(
      f.money({ label: 'Cost per acre', follows: metricLabel('Cost per hectare') }),
    ),
    totalCost: f.optional(f.money({ label: 'Total cost' })),
  },
  compute: (i) => {
    const theoretical = i.width * i.speed * (i.units === 'us' ? 5280 / SQFT_PER_ACRE : 0.1);
    const capacity = (theoretical * i.efficiency) / 100;
    const hours = i.area / capacity;
    return {
      capacity,
      hours,
      days: hours / i.dayLength,
      perDay: capacity * i.dayLength,
      theoretical,
      costPerArea: i.hourly === null ? null : i.hourly / capacity,
      totalCost: i.hourly === null ? null : i.hourly * hours,
    };
  },
  examples: [
    {
      title: '24 ft disk at 6 mph',
      inputs: { width: 24, speed: 6, area: 160, hourly: 140 },
      outputs: {
        capacity: 13.96363636,
        theoretical: 17.45454545,
        hours: 11.45833333,
        perDay: 139.6363636,
        days: 1.145833333,
        costPerArea: 10.02604167,
        totalCost: 1604.166667,
      },
    },
    {
      title: 'Narrow chisel plow',
      inputs: { width: 7, speed: 6, efficiency: 85, area: 40 },
      outputs: { capacity: 4.33 },
      tolerance: 0.005,
    },
    {
      title: 'Combine with 12 hour days',
      inputs: { width: 30, speed: 4, efficiency: 70, area: 600, dayLength: 12 },
      outputs: {
        capacity: 10.18181818,
        theoretical: 14.54545455,
        hours: 58.92857143,
        perDay: 122.1818182,
        days: 4.910714286,
      },
    },
    {
      title: 'Metric drill',
      inputs: { units: 'metric', width: 6, speed: 10, efficiency: 70, area: 84 },
      outputs: { capacity: 4.2, theoretical: 6, hours: 20, perDay: 42, days: 2 },
    },
  ],
});
