import { BTU, converter, FOOT, GRAVITY, POUND_FORCE } from '../_shared/convert';

export default converter({
  title: 'Power converter',
  summary:
    'Converts power between watts, kilowatts, horsepower, BTU per hour, and tons of refrigeration.',
  about:
    'Compare engines, motors, heaters, and air conditioners. Mechanical horsepower is 550 foot-pounds per second, metric horsepower (PS or CV) is 75 kilogram-force meters per second, and electric horsepower is exactly 746 W. BTU per hour uses the International Table BTU, and a ton of refrigeration is 12,000 of those.',
  tags: [
    'power',
    'horsepower to kw',
    'watts',
    'kilowatts',
    'hp',
    'ps',
    'btu/h',
    'ton of refrigeration',
    'engine',
    'how many kw in a horsepower',
  ],
  label: 'Power',
  units: {
    w: ['Watts', 'W', 1],
    kw: ['Kilowatts', 'kW', 1e3],
    mw: ['Megawatts', 'MW', 1e6],
    gw: ['Gigawatts', 'GW', 1e9],
    milliwatt: ['Milliwatts', 'mW', 1e-3],
    hp: ['Mechanical horsepower', 'hp', 550 * POUND_FORCE * FOOT],
    ps: ['Metric horsepower', 'PS', 75 * GRAVITY],
    ehp: ['Electric horsepower', 'hp electric', 746],
    btuh: ['BTU per hour', 'BTU/h', BTU / 3600],
    btus: ['BTU per second', 'BTU/s', BTU],
    rt: ['Tons of refrigeration', 'RT', (12000 * BTU) / 3600],
    kcalh: ['Kilocalories per hour', 'kcal/h', 4184 / 3600],
    cals: ['Calories per second', 'cal/s', 4.184],
    ftlbfs: ['Foot-pounds per second', 'ft·lbf/s', POUND_FORCE * FOOT],
    ftlbmin: ['Foot-pounds per minute', 'ft·lbf/min', (POUND_FORCE * FOOT) / 60],
  },
  examples: [
    {
      title: 'Engine power in kilowatts',
      inputs: { value: 200, from: 'hp', to: 'kw' },
      outputs: { result: 149.13998 },
      tolerance: 0.0003,
    },
    {
      title: 'Metric horsepower in watts',
      inputs: { value: 100, from: 'ps', to: 'w' },
      outputs: { result: 73549.88 },
      tolerance: 0.15,
    },
    {
      title: 'An air conditioner in kilowatts',
      inputs: { value: 12000, from: 'btuh', to: 'kw' },
      outputs: { result: 3.5168532 },
      tolerance: 7e-6,
    },
    {
      title: 'A ton of refrigeration in watts',
      inputs: { value: 1, from: 'rt', to: 'w' },
      outputs: { result: 3516.853 },
      tolerance: 0.007,
    },
    {
      title: 'Foot-pounds per minute in watts',
      inputs: { value: 1000, from: 'ftlbmin', to: 'w' },
      outputs: { result: 22.59697 },
      tolerance: 4.5e-5,
    },
  ],
});
