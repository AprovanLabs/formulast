import { converter, FOOT, GRAVITY, INCH, MILE } from '../_shared/convert';

export default converter({
  title: 'Acceleration conversion',
  summary:
    'Converts acceleration between m/s², ft/s², standard gravity, Gal, and speed gained per second.',
  about:
    'Converts how quickly speed changes. One g is standard gravity, exactly 9.80665 m/s², the unit used for g-forces in vehicles and rides. The Gal, one centimeter per second squared, and the milligal are used in geophysics to describe small differences in gravity. Units such as mph per second describe how a vehicle picks up speed.',
  tags: [
    'acceleration',
    'g to m/s2',
    'm/s2 to g',
    'g force',
    'ft/s2',
    'gal',
    'milligal',
    'standard gravity',
    'how many m/s2 in 1 g',
  ],
  label: 'Acceleration',
  units: {
    ms2: ['Meters per second squared', 'm/s²', 1],
    g: ['Standard gravity', 'g', GRAVITY],
    fts2: ['Feet per second squared', 'ft/s²', FOOT],
    ins2: ['Inches per second squared', 'in/s²', INCH],
    mg: ['Thousandths of g', 'mg₀', GRAVITY / 1000],
    ug: ['Millionths of g', 'µg₀', GRAVITY / 1e6],
    gal: ['Gal', 'Gal', 0.01],
    mgal: ['Milligal', 'mGal', 1e-5],
    kmhs: ['Kilometers per hour per second', 'km/h/s', 1 / 3.6],
    mphs: ['Miles per hour per second', 'mph/s', MILE / 3600],
    kms2: ['Kilometers per second squared', 'km/s²', 1000],
  },
  examples: [
    {
      title: 'Standard gravity in m/s²',
      inputs: { value: 1, from: 'g', to: 'ms2' },
      outputs: { result: 9.80665 },
    },
    {
      title: 'Gravity in ft/s²',
      inputs: { value: 1, from: 'g', to: 'fts2' },
      outputs: { result: 32.17405 },
      tolerance: 0.00001,
    },
    {
      title: 'Gravity in Gal',
      inputs: { value: 1, from: 'g', to: 'gal' },
      outputs: { result: 980.665 },
    },
    {
      title: '0 to 60 mph in 6 seconds',
      inputs: { value: 10, from: 'mphs', to: 'ms2' },
      outputs: { result: 4.4704 },
    },
    {
      title: 'Braking at 8 m/s²',
      inputs: { value: 8, from: 'ms2', to: 'g' },
      outputs: { result: 0.815773 },
      tolerance: 0.000002,
    },
  ],
});
