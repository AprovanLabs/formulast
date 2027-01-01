import { converter, FOOT, INCH, UK_GALLON, US_GALLON } from '../_shared/convert';

export default converter({
  title: 'Flow rate converter',
  summary:
    'Converts volumetric flow between liters per minute, gallons per minute, and cubic measures.',
  about:
    'For pumps, taps, ventilation fans, and rivers. Gallons are US liquid gallons unless marked imperial. The conversion is for volume only, so it does not correct gas flows for pressure or temperature.',
  tags: [
    'flow rate',
    'gpm',
    'cfm',
    'liters per minute',
    'l/min',
    'm3/h',
    'cubic feet per second',
    'pump',
    'discharge',
    'how many liters per minute',
  ],
  label: 'Flow rate',
  units: {
    lmin: ['Liters per minute', 'L/min', 1e-3 / 60],
    ls: ['Liters per second', 'L/s', 1e-3],
    lh: ['Liters per hour', 'L/h', 1e-3 / 3600],
    mlmin: ['Milliliters per minute', 'mL/min', 1e-6 / 60],
    m3s: ['Cubic meters per second', 'm³/s', 1],
    m3min: ['Cubic meters per minute', 'm³/min', 1 / 60],
    m3h: ['Cubic meters per hour', 'm³/h', 1 / 3600],
    gpm: ['US gallons per minute', 'gpm', US_GALLON / 60],
    gph: ['US gallons per hour', 'gph', US_GALLON / 3600],
    gpd: ['US gallons per day', 'gpd', US_GALLON / 86400],
    mgd: ['Million US gallons per day', 'MGD', (1e6 * US_GALLON) / 86400],
    ukgpm: ['Imperial gallons per minute', 'imp gpm', UK_GALLON / 60],
    cfm: ['Cubic feet per minute', 'cfm', FOOT ** 3 / 60],
    cfs: ['Cubic feet per second', 'cfs', FOOT ** 3],
    in3min: ['Cubic inches per minute', 'in³/min', INCH ** 3 / 60],
  },
  examples: [
    {
      title: 'A shower head in liters per minute',
      inputs: { value: 2, from: 'gpm', to: 'lmin' },
      outputs: { result: 7.570824 },
      tolerance: 1.5e-5,
    },
    {
      title: 'A fan in cubic meters per hour',
      inputs: { value: 100, from: 'cfm', to: 'm3h' },
      outputs: { result: 169.901064 },
      tolerance: 0.00034,
    },
    {
      title: 'A river in cubic meters per second',
      inputs: { value: 1000, from: 'cfs', to: 'm3s' },
      outputs: { result: 28.31685 },
      tolerance: 5.7e-5,
    },
    {
      title: 'Gallons per day in liters per second',
      inputs: { value: 10000, from: 'gpd', to: 'ls' },
      outputs: { result: 0.4381264 },
      tolerance: 8.8e-7,
    },
  ],
});
