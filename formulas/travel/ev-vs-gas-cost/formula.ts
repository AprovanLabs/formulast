import { defineFormula, f } from 'formulast';

const m = (o: Record<string, unknown>) => ({ metric: o });

export default defineFormula({
  title: 'EV vs gas running cost',
  summary:
    'Compares the yearly energy cost of an electric car and a gasoline car driven the same distance.',
  about:
    'This compares fuel and electricity only. Purchase price, insurance, maintenance, and incentives are left out. US EPA ratings in kWh per 100 miles are measured at the wall and already include charging losses, so leave losses at zero for those. If you use the consumption shown on the dashboard, add about 10%. For a mix of home and public charging, enter a blended price. The chart holds prices and distance steady.',
  tags: [
    'ev vs gas',
    'electric car cost',
    'cost to charge vs gas',
    'fuel savings',
    'is an ev cheaper',
    'cost per mile',
    'electric vehicle',
    'gas savings',
    'kwh',
    'running costs',
  ],
  equation:
    'EV cost = distance ÷ 100 × kWh per 100 ÷ (1 − losses) × price per kWh\ngas cost = distance ÷ mpg × price per gallon\nor distance ÷ 100 × L per 100 km × price per liter',
  sources: [
    {
      title: 'US Department of Energy, Vehicle Cost Calculator',
      url: 'https://afdc.energy.gov/calc/',
    },
  ],
  chart: {
    type: 'line',
    table: 'overTime',
    x: 'year',
    y: ['ev', 'gas'],
    title: 'Cumulative energy cost',
  },
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'us',
      options: { us: 'Miles and gallons', metric: 'Kilometers and liters' },
    }),
    distance: f.number({
      label: 'Distance per year',
      unit: 'mi',
      min: 100,
      max: 200000,
      default: 12000,
      follows: { units: m({ unit: 'km', default: 15000 }) },
    }),
    evUse: f.number({
      label: 'EV energy use',
      unit: 'kWh/100 mi',
      min: 5,
      max: 150,
      default: 30,
      follows: { units: m({ unit: 'kWh/100 km', default: 18 }) },
    }),
    powerPrice: f.money({ label: 'Electricity price per kWh', min: 0, max: 10, step: 0.01 }),
    gasUse: f.number({
      label: 'Gas mileage',
      unit: 'mpg',
      min: 1,
      max: 150,
      default: 28,
      follows: { units: m({ label: 'Fuel use', unit: 'L/100 km', default: 7.5 }) },
    }),
    gasPrice: f.money({
      label: 'Gas price per gallon',
      min: 0,
      max: 50,
      step: 0.01,
      follows: { units: m({ label: 'Fuel price per liter' }) },
    }),
    years: f.integer({ label: 'Years to compare', unit: 'years', min: 1, max: 30, default: 5 }),
    losses: f.percent({
      label: 'Charging losses to add',
      min: 0,
      max: 40,
      default: 0,
      advanced: true,
      help: 'Leave at 0 for ratings measured at the wall, such as EPA figures.',
    }),
  },
  outputs: {
    savings: f.money({
      label: 'Yearly savings with the EV',
      help: 'Negative when the EV costs more to run.',
    }),
    evYear: f.money({ label: 'EV energy per year' }),
    gasYear: f.money({
      label: 'Gasoline per year',
      follows: { units: m({ label: 'Fuel per year' }) },
    }),
    monthly: f.money({ label: 'Monthly savings with the EV' }),
    total: f.money({ label: 'Savings over the period' }),
    evPer100: f.money({
      label: 'EV cost per 100 miles',
      follows: { units: m({ label: 'EV cost per 100 km' }) },
    }),
    gasPer100: f.money({
      label: 'Gas cost per 100 miles',
      follows: { units: m({ label: 'Fuel cost per 100 km' }) },
    }),
    breakEven: f.number({
      label: 'Break-even price per kWh',
      unit: '$/kWh',
      decimals: 3,
      help: 'Above this electricity price the EV costs more to run.',
    }),
    kwh: f.number({ label: 'Electricity per year', unit: 'kWh', decimals: 0 }),
    fuel: f.number({
      label: 'Fuel per year',
      unit: 'gal',
      decimals: 0,
      follows: { units: m({ unit: 'L' }) },
    }),
    overTime: f.table({
      label: 'Cumulative cost',
      columns: {
        year: f.integer({ label: 'Year' }),
        ev: f.money({ label: 'Electric' }),
        gas: f.money({ label: 'Gasoline' }),
      },
    }),
  },
  compute: ({ units, distance, evUse, powerPrice, gasUse, gasPrice, years, losses }) => {
    const kwh = ((distance / 100) * evUse) / (1 - losses / 100);
    const fuel = units === 'us' ? distance / gasUse : (distance / 100) * gasUse;
    const evYear = kwh * powerPrice;
    const gasYear = fuel * gasPrice;
    const savings = gasYear - evYear;
    const overTime = [];
    for (let y = 0; y <= years; y++) overTime.push({ year: y, ev: evYear * y, gas: gasYear * y });
    return {
      savings,
      evYear,
      gasYear,
      monthly: savings / 12,
      total: savings * years,
      evPer100: (evYear / distance) * 100,
      gasPer100: (gasYear / distance) * 100,
      breakEven: gasYear / kwh,
      kwh,
      fuel,
      overTime,
    };
  },
  examples: [
    {
      title: 'Typical commute with home charging',
      inputs: { distance: 12000, evUse: 30, powerPrice: 0.17, gasUse: 28, gasPrice: 3.3 },
      outputs: {
        evYear: 612.0,
        gasYear: 1414.285714,
        savings: 802.2857143,
        total: 4011.428571,
        kwh: 3600,
        breakEven: 0.3928571429,
      },
    },
    {
      title: 'Metric units with charging losses',
      inputs: {
        units: 'metric',
        distance: 15000,
        evUse: 17,
        powerPrice: 0.3,
        gasUse: 7,
        gasPrice: 1.8,
        losses: 10,
        years: 2,
      },
      outputs: {
        evYear: 850.0,
        gasYear: 1890.0,
        fuel: 1050,
        overTime: [{ ev: 0, gas: 0 }, { ev: 850.0 }, { gas: 3780.0 }],
      },
    },
    {
      title: 'Public fast charging against a hybrid',
      inputs: { distance: 10000, evUse: 35, powerPrice: 0.45, gasUse: 50, gasPrice: 3 },
      outputs: { savings: -975.0, evPer100: 15.75, gasPer100: 6 },
    },
  ],
});
