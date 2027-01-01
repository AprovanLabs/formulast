import { check, defineFormula, f } from 'formulast';
import { duration } from '../_shared/common';

export default defineFormula({
  title: 'EV charging',
  summary:
    'Estimates the time, energy, and cost to charge an electric car between two battery levels.',
  about:
    'Charging time is the energy added divided by the power that reaches the battery. Some power is lost as heat, often around 10% on a home charger, and you pay for that too. The estimate assumes steady power. DC fast charging slows sharply above about 80%, so use a lower average power for sessions that go that high.',
  tags: [
    'electric car',
    'charging time',
    'charging cost',
    'kwh',
    'battery',
    'electric vehicle',
    'range',
    'how long to charge my ev',
  ],
  equation:
    'energy added = capacity × (target − start)\nenergy drawn = energy added ÷ efficiency\ntime = energy drawn ÷ charger power\ncost = energy drawn × price per kWh',
  inputs: {
    capacity: f.number({ label: 'Usable battery capacity', unit: 'kWh', min: 1, max: 1000 }),
    start: f.percent({ label: 'Charge now', min: 0, max: 100 }),
    target: f.percent({ label: 'Target charge', min: 0, max: 100, default: 80 }),
    power: f.number({
      label: 'Charger power',
      unit: 'kW',
      min: 0.5,
      max: 1000,
      help: 'About 1.4 kW from a wall outlet, 7 to 11 kW from a home charger, 50 to 350 kW at a fast charger.',
    }),
    price: f.money({ label: 'Price per kWh', min: 0, max: 100, step: 0.01 }),
    efficiency: f.percent({
      label: 'Charging efficiency',
      min: 50,
      max: 100,
      default: 90,
      advanced: true,
    }),
    distanceUnit: f.choice({
      label: 'Distance unit',
      default: 'mi',
      options: { mi: 'Miles', km: 'Kilometers' },
    }),
    consumption: f.number({
      label: 'Energy use per 100 miles',
      unit: 'kWh',
      min: 5,
      max: 200,
      default: 30,
      help: 'Typically 25 to 35 kWh.',
      follows: {
        distanceUnit: {
          km: { label: 'Energy use per 100 km', default: 20, help: 'Typically 15 to 22 kWh.' },
        },
      },
    }),
  },
  outputs: {
    time: f.text({ label: 'Charging time' }),
    hours: f.number({ label: 'Charging hours', unit: 'h', decimals: 2 }),
    cost: f.money({ label: 'Cost of this charge' }),
    added: f.number({ label: 'Energy added to the battery', unit: 'kWh', decimals: 1 }),
    drawn: f.number({ label: 'Energy drawn from the grid', unit: 'kWh', decimals: 1 }),
    rangeAdded: f.number({
      label: 'Range added',
      unit: 'mi',
      decimals: 0,
      follows: { distanceUnit: { km: { unit: 'km' } } },
    }),
    costPer100: f.money({
      label: 'Cost per 100 miles',
      follows: { distanceUnit: { km: { label: 'Cost per 100 km' } } },
    }),
  },
  compute: ({ capacity, start, target, power, price, efficiency, consumption }) => {
    check(target > start, 'The target charge must be higher than the charge now.', 'target');
    const added = (capacity * (target - start)) / 100;
    const drawn = added / (efficiency / 100);
    const hours = drawn / power;

    return {
      time: duration(hours * 60),
      hours,
      cost: drawn * price,
      added,
      drawn,
      rangeAdded: (added / consumption) * 100,
      costPer100: (consumption / (efficiency / 100)) * price,
    };
  },
  examples: [
    {
      title: 'Overnight at home',
      inputs: { capacity: 75, start: 20, target: 80, power: 10, price: 0.16 },
      outputs: { added: 45, drawn: 50, hours: 5, time: '5 h', cost: 8, rangeAdded: 150 },
    },
    {
      title: 'Fast charger, no losses',
      inputs: {
        capacity: 60,
        start: 10,
        target: 60,
        power: 120,
        price: 0.5,
        efficiency: 100,
        consumption: 15,
        distanceUnit: 'km',
      },
      outputs: { time: '15 min', cost: 15, rangeAdded: 200, costPer100: 7.5 },
    },
    {
      title: 'Default energy use in kilometers',
      inputs: {
        capacity: 60,
        start: 10,
        target: 60,
        power: 120,
        price: 0.5,
        efficiency: 100,
        distanceUnit: 'km',
      },
      outputs: { rangeAdded: 150, costPer100: 10 },
    },
  ],
  refusals: [
    {
      inputs: { capacity: 60, start: 80, target: 50, power: 7, price: 0.2 },
      message: 'higher than',
    },
  ],
});
