import { converter, FOOT, INCH, MILE, NAUTICAL_MILE, YARD } from '../_shared/convert';

export default converter({
  title: 'What is this length in other units?',
  summary:
    'Converts a length or distance between metric, US customary, nautical, and astronomical units.',
  about:
    'Use this for anything from a screw thread to the distance to a star. The inch, foot, yard, and mile follow the 1959 international definition, in which one inch is exactly 25.4 mm. The fathom and the chain are taken as 6 and 66 international feet. The light-year uses a Julian year of 365.25 days.',
  tags: [
    'length',
    'distance',
    'inches to cm',
    'feet to meters',
    'miles to km',
    'height',
    'metric',
    'imperial',
    'nautical mile',
    'light year',
  ],
  label: 'Length',
  units: {
    nm: ['Nanometers', 'nm', 1e-9],
    um: ['Micrometers', 'µm', 1e-6],
    mm: ['Millimeters', 'mm', 1e-3],
    cm: ['Centimeters', 'cm', 0.01],
    m: ['Meters', 'm', 1],
    km: ['Kilometers', 'km', 1000],
    in: ['Inches', 'in', INCH],
    ft: ['Feet', 'ft', FOOT],
    yd: ['Yards', 'yd', YARD],
    mi: ['Miles', 'mi', MILE],
    nmi: ['Nautical miles', 'nmi', NAUTICAL_MILE],
    fathom: ['Fathoms', 'ftm', 6 * FOOT],
    chain: ['Chains', 'ch', 66 * FOOT],
    mil: ['Thousandths of an inch', 'mil', INCH / 1000],
    au: ['Astronomical units', 'au', 149597870700],
    ly: ['Light-years', 'ly', 9460730472580800],
    pc: ['Parsecs', 'pc', (648000 / Math.PI) * 149597870700],
  },
  examples: [
    {
      title: 'A 5K run in miles',
      inputs: { value: 5, from: 'km', to: 'mi' },
      outputs: { result: 3.10685596 },
      tolerance: 6.2e-6,
    },
    {
      title: 'A foot in centimeters',
      inputs: { value: 12, from: 'in', to: 'cm' },
      outputs: { result: 30.48 },
      tolerance: 6.1e-5,
    },
    {
      title: 'Nautical miles to meters',
      inputs: { value: 10, from: 'nmi', to: 'm' },
      outputs: { result: 18520.0 },
      tolerance: 0.037,
    },
    {
      title: 'One light-year in kilometers',
      inputs: { value: 1, from: 'ly', to: 'km' },
      outputs: { result: 9460730000000.0 },
      tolerance: 19000000.0,
    },
    {
      title: 'One parsec in meters',
      inputs: { value: 1, from: 'pc', to: 'm' },
      outputs: { result: 3.085678e16 },
      tolerance: 62000000000.0,
    },
  ],
});
