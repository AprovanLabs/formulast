import { converter, FOOT, GRAVITY, INCH, POUND_FORCE } from '../_shared/convert';

export default converter({
  title: 'What is this pressure in other units?',
  summary:
    'Converts pressure between psi, bar, pascals, atmospheres, and mercury or water column units.',
  about:
    'Handy for tire pressures, weather reports, and engineering data. The conversion keeps the same reference, so a gauge reading stays a gauge reading. Mercury and water columns use their conventional definitions, and one torr is exactly 1/760 of a standard atmosphere. Hectopascals and millibars are the same size.',
  tags: [
    'pressure',
    'psi to bar',
    'kpa',
    'pascal',
    'atmosphere',
    'atm',
    'mmhg',
    'inhg',
    'torr',
    'tire pressure',
  ],
  label: 'Pressure',
  units: {
    psi: ['Pounds per square inch', 'psi', POUND_FORCE / INCH ** 2],
    bar: ['Bars', 'bar', 1e5],
    kpa: ['Kilopascals', 'kPa', 1000],
    pa: ['Pascals', 'Pa', 1],
    hpa: ['Hectopascals', 'hPa', 100],
    mbar: ['Millibars', 'mbar', 100],
    mpa: ['Megapascals', 'MPa', 1e6],
    atm: ['Standard atmospheres', 'atm', 101325],
    mmhg: ['Millimeters of mercury', 'mmHg', 133.322387415],
    inhg: ['Inches of mercury', 'inHg', 133.322387415 * 25.4],
    torr: ['Torr', 'Torr', 101325 / 760],
    cmh2o: ['Centimeters of water', 'cmH₂O', GRAVITY * 10],
    inh2o: ['Inches of water', 'inH₂O', GRAVITY * 25.4],
    fth2o: ['Feet of water', 'ftH₂O', GRAVITY * 304.8],
    kgfcm2: ['Kilograms-force per cm²', 'kgf/cm²', GRAVITY * 1e4],
    psf: ['Pounds per square foot', 'psf', POUND_FORCE / FOOT ** 2],
    ksi: ['Kips per square inch', 'ksi', (1000 * POUND_FORCE) / INCH ** 2],
  },
  examples: [
    {
      title: 'Tire pressure in bar',
      inputs: { value: 32, from: 'psi', to: 'bar' },
      outputs: { result: 2.20632224 },
      tolerance: 4.4e-6,
    },
    {
      title: 'One atmosphere in psi',
      inputs: { value: 1, from: 'atm', to: 'psi' },
      outputs: { result: 14.6959494 },
      tolerance: 2.9e-5,
    },
    {
      title: 'Barometric pressure in hPa',
      inputs: { value: 29.92, from: 'inhg', to: 'hpa' },
      outputs: { result: 1013.20759 },
      tolerance: 0.002,
    },
    {
      title: 'Inches of water in pascals',
      inputs: { value: 1, from: 'inh2o', to: 'pa' },
      outputs: { result: 249.0889 },
      tolerance: 0.0005,
    },
    {
      title: 'A ksi in megapascals',
      inputs: { value: 1, from: 'ksi', to: 'mpa' },
      outputs: { result: 6.894757 },
      tolerance: 1.4e-5,
    },
  ],
});
