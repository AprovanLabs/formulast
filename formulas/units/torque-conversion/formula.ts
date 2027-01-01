import { converter, FOOT, GRAVITY, INCH, POUND_FORCE } from '../_shared/convert';

export default converter({
  title: 'Torque converter',
  summary:
    'Converts torque between newton-meters, pound-feet, pound-inches, and kilogram-force meters.',
  about:
    'Use this to match a torque wrench to a service manual or to compare engine figures. Pound-feet and foot-pounds mean the same thing on a wrench. Pound-force and kilogram-force values assume standard gravity.',
  tags: [
    'torque',
    'nm to ft-lb',
    'foot pounds',
    'pound feet',
    'inch pounds',
    'newton meters',
    'torque wrench',
    'kgf m',
    'moment of force',
    'how many ft-lb in a nm',
  ],
  label: 'Torque',
  units: {
    nm: ['Newton-meters', 'N·m', 1],
    ncm: ['Newton-centimeters', 'N·cm', 0.01],
    nmm: ['Newton-millimeters', 'N·mm', 1e-3],
    knm: ['Kilonewton-meters', 'kN·m', 1e3],
    lbfft: ['Pound-feet', 'lbf·ft', POUND_FORCE * FOOT],
    lbfin: ['Pound-inches', 'lbf·in', POUND_FORCE * INCH],
    ozfin: ['Ounce-inches', 'ozf·in', (POUND_FORCE / 16) * INCH],
    kgfm: ['Kilogram-force meters', 'kgf·m', GRAVITY],
    kgfcm: ['Kilogram-force centimeters', 'kgf·cm', GRAVITY / 100],
    dyncm: ['Dyne-centimeters', 'dyn·cm', 1e-7],
  },
  examples: [
    {
      title: 'Lug nuts in pound-feet',
      inputs: { value: 110, from: 'nm', to: 'lbfft' },
      outputs: { result: 81.1318333 },
      tolerance: 0.00016,
    },
    {
      title: 'Pound-feet to pound-inches',
      inputs: { value: 10, from: 'lbfft', to: 'lbfin' },
      outputs: { result: 120.0 },
      tolerance: 0.00024,
    },
    {
      title: 'Pound-inches to newton-meters',
      inputs: { value: 50, from: 'lbfin', to: 'nm' },
      outputs: { result: 5.64924 },
      tolerance: 1.1e-5,
    },
    {
      title: 'Ounce-inches to newton-millimeters',
      inputs: { value: 10, from: 'ozfin', to: 'nmm' },
      outputs: { result: 70.61552 },
      tolerance: 0.00014,
    },
    {
      title: 'kgf·m to newton-meters',
      inputs: { value: 1, from: 'kgfm', to: 'nm' },
      outputs: { result: 9.80665 },
      tolerance: 2e-5,
    },
  ],
});
