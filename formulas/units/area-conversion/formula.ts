import { converter, FOOT, INCH, MILE, YARD } from '../_shared/convert';

export default converter({
  title: 'Area converter',
  summary:
    'Converts area between square meters, square feet, acres, hectares, and other square units.',
  about:
    'Useful for comparing floor plans, land listings, and garden plots. The acre here is the international acre of 43,560 square feet. Older US land surveys used an acre based on the survey foot, which is larger by about four parts in a million.',
  tags: [
    'area',
    'square feet to square meters',
    'acres to hectares',
    'sq ft',
    'm2',
    'acreage',
    'land',
    'floor area',
    'square miles',
    'how many square feet in an acre',
  ],
  label: 'Area',
  units: {
    mm2: ['Square millimeters', 'mm²', 1e-6],
    cm2: ['Square centimeters', 'cm²', 1e-4],
    m2: ['Square meters', 'm²', 1],
    are: ['Ares', 'a', 100],
    ha: ['Hectares', 'ha', 1e4],
    km2: ['Square kilometers', 'km²', 1e6],
    in2: ['Square inches', 'in²', INCH ** 2],
    ft2: ['Square feet', 'ft²', FOOT ** 2],
    yd2: ['Square yards', 'yd²', YARD ** 2],
    acre: ['Acres', 'ac', 43560 * FOOT ** 2],
    mi2: ['Square miles', 'mi²', MILE ** 2],
  },
  examples: [
    {
      title: 'An apartment in square meters',
      inputs: { value: 1200, from: 'ft2', to: 'm2' },
      outputs: { result: 111.483648 },
      tolerance: 0.00022,
    },
    {
      title: 'A square mile in acres',
      inputs: { value: 1, from: 'mi2', to: 'acre' },
      outputs: { result: 640.0 },
      tolerance: 0.0013,
    },
    {
      title: 'A square inch in square centimeters',
      inputs: { value: 1, from: 'in2', to: 'cm2' },
      outputs: { result: 6.4516 },
      tolerance: 1.3e-5,
    },
    {
      title: 'A hectare in square yards',
      inputs: { value: 1, from: 'ha', to: 'yd2' },
      outputs: { result: 11959.8999 },
      tolerance: 0.024,
    },
    {
      title: 'A square mile in square kilometers',
      inputs: { value: 1, from: 'mi2', to: 'km2' },
      outputs: { result: 2.589988 },
      tolerance: 5.2e-6,
    },
  ],
});
