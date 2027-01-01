import { check, defineFormula, f } from 'formulast';
import { ceil, measure, result, SQFT_PER_ACRE, units } from '../_shared/common';

export default defineFormula({
  title: 'Sprayer calibration',
  summary:
    'Relates nozzle flow, travel speed, and application rate for a boom sprayer, and works out tank loads.',
  about:
    'Fill in any two of nozzle flow, speed, and application rate to get the third. Measure flow by catching the output of several nozzles for a minute and averaging, and time the sprayer over a measured course in the field. Add the tank size and field area to see how many loads the job takes and how much to mix for the last one. The product rate is in whatever unit the label uses, such as ounces or liters per acre or hectare. The result assumes even broadcast coverage.',
  caution:
    'Follow the product label for rates, protective equipment, and mixing. The label is the law.',
  tags: [
    'sprayer',
    'nozzle',
    'gallons per acre',
    'tank mix',
    'herbicide',
    'how fast should i spray',
    'boom sprayer',
    'crops',
  ],
  equation:
    'gal/acre = 5940 × gal/min ÷ (mph × spacing in inches)\nL/ha = 60,000 × L/min ÷ (km/h × spacing in cm)\narea per tank = tank size ÷ rate',
  sources: [
    {
      title: 'NDSU Extension: Spray Equipment and Calibration',
      url: 'https://www.ndsu.edu/agriculture/extension/publications/spray-equipment-and-calibration',
    },
  ],
  inputs: {
    units: units(),
    spacing: measure(
      'in',
      'cm',
      { label: 'Nozzle spacing', min: 4, max: 120, default: 20 },
      { min: 10, max: 300, default: 50 },
    ),
    flow: f.optional(measure('gal/min', 'L/min', { label: 'Flow per nozzle', min: 0.01, max: 20 })),
    speed: f.optional(measure('mph', 'km/h', { label: 'Travel speed', min: 0.5, max: 50 })),
    rate: f.optional(
      measure('gal/acre', 'L/ha', { label: 'Application rate', min: 0.5, max: 2000 }),
    ),
    tank: f.optional(measure('gal', 'L', { label: 'Tank size', min: 1, max: 20000 })),
    area: f.optional(measure('acres', 'ha', { label: 'Area to spray', min: 0.1, max: 1e6 })),
    product: f.optional(
      f.number({
        label: 'Product per acre or hectare',
        min: 0.001,
        max: 10000,
        help: 'Optional, in the label’s unit, such as fl oz or liters.',
      }),
    ),
  },
  solve: { inputs: ['flow', 'speed', 'rate'], count: 2 },
  headline: 'solved',
  outputs: {
    solved: f.text({ label: 'Solved for' }),
    rateOut: result('Application rate', 'gal/acre', 'L/ha', 2),
    flowOut: result('Flow per nozzle', 'gal/min', 'L/min', 3),
    speedOut: result('Travel speed', 'mph', 'km/h', 2),
    perTank: f.optional(result('Area per tank', 'acres', 'ha', 1)),
    productPerTank: f.optional(
      f.number({
        label: 'Product per full tank',
        decimals: 2,
        help: 'In the same unit as the product rate.',
      }),
    ),
    totalSpray: f.optional(result('Total spray mix', 'gal', 'L', 0)),
    totalProduct: f.optional(f.number({ label: 'Total product', decimals: 2 })),
    loads: f.optional(f.integer({ label: 'Tank loads' })),
    lastLoad: f.optional(result('Mix for the last load', 'gal', 'L', 0)),
  },
  compute: (i) => {
    const given = [i.flow, i.speed, i.rate].filter((v) => v !== null).length;
    check(given === 2, 'Enter exactly two of flow, speed, and application rate.');
    const k = i.units === 'us' ? (SQFT_PER_ACRE * 12) / (5280 / 60) : 60000;
    const flow = i.flow ?? (i.rate! * i.speed! * i.spacing) / k;
    const speed = i.speed ?? (flow * k) / (i.rate! * i.spacing);
    const rate = i.rate ?? (flow * k) / (speed * i.spacing);
    const perTank = i.tank === null ? null : i.tank / rate;
    const totalSpray = i.area === null ? null : i.area * rate;
    const loads = totalSpray !== null && i.tank !== null ? ceil(totalSpray / i.tank) : null;
    return {
      solved: i.rate === null ? 'rateOut' : i.flow === null ? 'flowOut' : 'speedOut',
      rateOut: rate,
      flowOut: flow,
      speedOut: speed,
      perTank,
      productPerTank: perTank !== null && i.product !== null ? perTank * i.product : null,
      totalSpray,
      totalProduct: i.area !== null && i.product !== null ? i.area * i.product : null,
      loads,
      lastLoad: loads === null ? null : totalSpray! - (loads - 1) * i.tank!,
    };
  },
  examples: [
    {
      title: 'Rate from measured nozzle flow',
      inputs: { flow: 0.2, speed: 6, tank: 500, area: 120, product: 32 },
      outputs: {
        rateOut: 9.9,
        flowOut: 0.2,
        speedOut: 6,
        perTank: 50.50505051,
        productPerTank: 1616.161616,
        totalSpray: 1188,
        totalProduct: 3840,
        loads: 3,
        lastLoad: 188,
      },
    },
    {
      title: 'Speed for 10 gallons per acre',
      inputs: { spacing: 24, flow: 0.2, rate: 10 },
      outputs: { solved: 'speedOut', speedOut: 4.95 },
    },
    {
      title: 'Nozzle size for 15 gallons per acre',
      inputs: { speed: 12, rate: 15 },
      outputs: { solved: 'flowOut', flowOut: 0.6060606061 },
    },
    {
      title: 'Metric sprayer',
      inputs: { units: 'metric', flow: 1.05, speed: 18, tank: 3000, area: 100 },
      outputs: {
        rateOut: 70,
        flowOut: 1.05,
        speedOut: 18,
        perTank: 42.85714286,
        totalSpray: 7000,
        loads: 3,
        lastLoad: 1000,
      },
    },
  ],
  refusals: [{ inputs: { flow: 0.2 }, message: 'exactly two' }],
});
