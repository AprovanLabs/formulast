import { converter, FOOT, INCH, MILE, NAUTICAL_MILE } from '../_shared/convert';

export default converter({
  title: 'Speed converter',
  summary: 'Converts speed between km/h, mph, meters per second, knots, and feet per second.',
  about:
    'Converts a steady speed for driving, sailing, flying, or physics homework. One knot is one nautical mile per hour. The Mach number is left out because the speed of sound changes with air temperature. For pace in minutes per kilometer or mile, use a running pace tool.',
  tags: [
    'speed',
    'velocity',
    'mph to km/h',
    'kph',
    'knots',
    'meters per second',
    'feet per second',
    'wind speed',
    'how fast is this in mph',
  ],
  label: 'Speed',
  units: {
    kmh: ['Kilometers per hour', 'km/h', 1000 / 3600],
    mph: ['Miles per hour', 'mph', MILE / 3600],
    ms: ['Meters per second', 'm/s', 1],
    kms: ['Kilometers per second', 'km/s', 1000],
    kn: ['Knots', 'kn', NAUTICAL_MILE / 3600],
    fts: ['Feet per second', 'ft/s', FOOT],
    ftmin: ['Feet per minute', 'ft/min', FOOT / 60],
    ins: ['Inches per second', 'in/s', INCH],
    c: ['Speed of light', 'c', 299792458],
  },
  examples: [
    {
      title: 'Highway speed in km/h',
      inputs: { value: 65, from: 'mph', to: 'kmh' },
      outputs: { result: 104.60736 },
      tolerance: 0.00021,
    },
    {
      title: 'Wind in knots to m/s',
      inputs: { value: 20, from: 'kn', to: 'ms' },
      outputs: { result: 10.288888 },
      tolerance: 2.1e-5,
    },
    {
      title: '100 km/h in m/s',
      inputs: { value: 100, from: 'kmh', to: 'ms' },
      outputs: { result: 27.77778 },
      tolerance: 5.6e-5,
    },
    {
      title: 'Feet per minute to m/s',
      inputs: { value: 1000, from: 'ftmin', to: 'ms' },
      outputs: { result: 5.08 },
      tolerance: 1e-5,
    },
  ],
});
