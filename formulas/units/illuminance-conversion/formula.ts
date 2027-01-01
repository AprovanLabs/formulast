import { converter, FOOT } from '../_shared/convert';

export default converter({
  title: 'Illuminance conversion',
  summary: 'Converts illuminance between lux, foot-candles, and phot.',
  about:
    'Illuminance is the light falling on a surface. One lux is one lumen per square meter and one foot-candle is one lumen per square foot, so a foot-candle is about 10.76 lux. The phot, an older CGS unit, is one lumen per square centimeter. Offices are often lit to a few hundred lux, and direct sunlight reaches around 100,000 lux.',
  tags: [
    'lux to foot candles',
    'foot candles to lux',
    'illuminance',
    'footcandle',
    'fc to lux',
    'phot',
    'lighting level',
    'light meter',
    'how many lux in a foot candle',
  ],
  label: 'Illuminance',
  units: {
    lx: ['Lux', 'lx', 1],
    fc: ['Foot-candles', 'fc', 1 / FOOT ** 2],
    klx: ['Kilolux', 'klx', 1000],
    mlx: ['Millilux', 'mlx', 0.001],
    ph: ['Phot', 'ph', 10000],
    lmft2: ['Lumens per square foot', 'lm/ft²', 1 / FOOT ** 2],
    lmm2: ['Lumens per square meter', 'lm/m²', 1],
  },
  examples: [
    {
      title: 'Office lighting in lux',
      inputs: { value: 50, from: 'fc', to: 'lx' },
      outputs: { result: 538.1955 },
      tolerance: 0.0005,
    },
    {
      title: 'One foot-candle',
      inputs: { value: 1, from: 'fc', to: 'lx' },
      outputs: { result: 10.76391 },
      tolerance: 0.00001,
    },
    {
      title: 'Lux to foot-candles',
      inputs: { value: 1000, from: 'lx', to: 'fc' },
      outputs: { result: 92.90304 },
    },
    {
      title: 'Phot to lux',
      inputs: { value: 2, from: 'ph', to: 'lx' },
      outputs: { result: 20000 },
    },
  ],
});
