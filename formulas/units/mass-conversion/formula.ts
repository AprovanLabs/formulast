import { converter, FOOT, GRAIN, OUNCE, POUND, POUND_FORCE } from '../_shared/convert';

export default converter({
  title: 'Mass and weight converter',
  summary:
    'Converts mass or everyday weight between grams, kilograms, ounces, pounds, stones, and tons.',
  about:
    'Converts the mass of an object, which is what most people mean by its weight. Pounds and ounces are avoirdupois, with one pound fixed at exactly 0.45359237 kg. Precious metals use the heavier troy ounce, and gems use the metric carat of 200 mg. Check which ton you mean: the US short ton, the UK long ton, and the metric tonne all differ.',
  tags: [
    'weight',
    'kg to lbs',
    'pounds to kilograms',
    'ounces to grams',
    'stone',
    'ton',
    'tonne',
    'troy ounce',
    'carat',
    'how many pounds in a kg',
  ],
  label: 'Mass',
  units: {
    ug: ['Micrograms', 'µg', 1e-9],
    mg: ['Milligrams', 'mg', 1e-6],
    g: ['Grams', 'g', 1e-3],
    kg: ['Kilograms', 'kg', 1],
    t: ['Metric tonnes', 't', 1000],
    oz: ['Ounces', 'oz', OUNCE],
    lb: ['Pounds', 'lb', POUND],
    st: ['Stones', 'st', 14 * POUND],
    shortTon: ['US short tons', 'short ton', 2000 * POUND],
    longTon: ['UK long tons', 'long ton', 2240 * POUND],
    ct: ['Carats', 'ct', 2e-4],
    gr: ['Grains', 'gr', GRAIN],
    ozt: ['Troy ounces', 'ozt', 480 * GRAIN],
    dwt: ['Pennyweights', 'dwt', 24 * GRAIN],
    slug: ['Slugs', 'slug', POUND_FORCE / FOOT],
  },
  examples: [
    {
      title: 'Body weight in pounds',
      inputs: { value: 70, from: 'kg', to: 'lb' },
      outputs: { result: 154.323573 },
      tolerance: 0.00031,
    },
    {
      title: 'Ounces to grams',
      inputs: { value: 8, from: 'oz', to: 'g' },
      outputs: { result: 226.79616 },
      tolerance: 0.00045,
    },
    {
      title: 'A troy ounce in grams',
      inputs: { value: 1, from: 'ozt', to: 'g' },
      outputs: { result: 31.10348 },
      tolerance: 6.2e-5,
    },
    {
      title: 'A long ton in kilograms',
      inputs: { value: 1, from: 'longTon', to: 'kg' },
      outputs: { result: 1016.047 },
      tolerance: 0.002,
    },
    {
      title: 'Ten stone in pounds',
      inputs: { value: 10, from: 'st', to: 'lb' },
      outputs: { result: 140.0 },
      tolerance: 0.00028,
    },
    {
      title: 'A slug in kilograms',
      inputs: { value: 1, from: 'slug', to: 'kg' },
      outputs: { result: 14.5939 },
      tolerance: 2.9e-5,
    },
  ],
});
