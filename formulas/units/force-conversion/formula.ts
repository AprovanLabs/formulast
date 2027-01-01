import { converter, FOOT, GRAVITY, POUND, POUND_FORCE } from '../_shared/convert';

export default converter({
  title: 'Force converter',
  summary: 'Converts force between newtons, pounds-force, kilograms-force, kips, and dynes.',
  about:
    'Converts a push, pull, or load expressed as a force. Pound-force, kilogram-force, and their relatives are the weight of that mass under standard gravity of 9.80665 m/s². A kip is 1,000 pounds-force. To convert the mass of an object, use the mass converter.',
  tags: [
    'force',
    'newtons',
    'lbf',
    'pounds to newtons',
    'kgf',
    'kilopond',
    'kip',
    'dyne',
    'load',
    'how many newtons in a pound',
  ],
  label: 'Force',
  units: {
    n: ['Newtons', 'N', 1],
    kn: ['Kilonewtons', 'kN', 1e3],
    mn: ['Meganewtons', 'MN', 1e6],
    millinewton: ['Millinewtons', 'mN', 1e-3],
    lbf: ['Pounds-force', 'lbf', POUND_FORCE],
    ozf: ['Ounces-force', 'ozf', POUND_FORCE / 16],
    kip: ['Kips', 'kip', 1000 * POUND_FORCE],
    tonf: ['US short tons-force', 'tonf', 2000 * POUND_FORCE],
    kgf: ['Kilograms-force', 'kgf', GRAVITY],
    gf: ['Grams-force', 'gf', GRAVITY / 1000],
    tf: ['Metric tonnes-force', 'tf', GRAVITY * 1000],
    dyn: ['Dynes', 'dyn', 1e-5],
    pdl: ['Poundals', 'pdl', POUND * FOOT],
  },
  examples: [
    {
      title: 'Pounds-force to newtons',
      inputs: { value: 100, from: 'lbf', to: 'n' },
      outputs: { result: 444.8222 },
      tolerance: 0.00089,
    },
    {
      title: 'A kip in kilonewtons',
      inputs: { value: 1, from: 'kip', to: 'kn' },
      outputs: { result: 4.448222 },
      tolerance: 8.9e-6,
    },
    {
      title: 'Kilograms-force to newtons',
      inputs: { value: 10, from: 'kgf', to: 'n' },
      outputs: { result: 98.0665 },
      tolerance: 0.0002,
    },
    {
      title: 'A poundal in newtons',
      inputs: { value: 1, from: 'pdl', to: 'n' },
      outputs: { result: 0.138255 },
      tolerance: 2.8e-7,
    },
    {
      title: 'An ounce-force in newtons',
      inputs: { value: 1, from: 'ozf', to: 'n' },
      outputs: { result: 0.2780139 },
      tolerance: 5.6e-7,
    },
  ],
});
