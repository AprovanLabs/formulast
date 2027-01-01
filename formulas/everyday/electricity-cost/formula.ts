import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'How much does it cost to run this appliance?',
  summary:
    'Estimates the daily, monthly, and yearly electricity cost of an appliance from its wattage.',
  about:
    'Find the wattage on the appliance label or measure it with a plug-in meter, and take the price per kilowatt-hour from your bill. Heaters, fridges, and air conditioners cycle on and off, so lower the duty cycle to the share of time they actually draw power. A month is counted as one twelfth of a 365-day year. Fixed charges on the bill are not included.',
  tags: [
    'electricity cost',
    'energy cost',
    'kwh',
    'appliance',
    'power bill',
    'wattage',
    'running cost',
    'utility',
  ],
  equation: 'kWh per day = watts × count × hours × duty cycle ÷ 1000\ncost = kWh × price per kWh',
  sources: [
    {
      title: 'U.S. Department of Energy, Estimating Appliance and Home Electronic Energy Use',
      url: 'https://www.energy.gov/energysaver/estimating-appliance-and-home-electronic-energy-use',
    },
  ],
  inputs: {
    watts: f.number({ label: 'Power draw', unit: 'W', min: 0, max: 1e7 }),
    hoursPerDay: f.number({ label: 'Hours used per day', unit: 'h', min: 0, max: 24 }),
    rate: f.money({ label: 'Price per kWh', min: 0, max: 100, step: 0.01, decimals: 3 }),
    daysPerWeek: f.number({ label: 'Days used per week', min: 0, max: 7, default: 7 }),
    count: f.integer({
      label: 'Number of appliances',
      min: 1,
      max: 10000,
      default: 1,
      advanced: true,
    }),
    dutyCycle: f.percent({
      label: 'Share of time drawing power',
      min: 0,
      max: 100,
      default: 100,
      advanced: true,
    }),
  },
  outputs: {
    monthly: f.money({ label: 'Cost per month' }),
    daily: f.money({ label: 'Cost per day of use' }),
    weekly: f.money({ label: 'Cost per week' }),
    yearly: f.money({ label: 'Cost per year' }),
    hourly: f.money({ label: 'Cost per hour', decimals: 3 }),
    kwhMonth: f.number({ label: 'Energy per month', unit: 'kWh', decimals: 1 }),
    kwhYear: f.number({ label: 'Energy per year', unit: 'kWh', decimals: 0 }),
  },
  compute: ({ watts, hoursPerDay, rate, daysPerWeek, count, dutyCycle }) => {
    const kw = (watts * count * dutyCycle) / 100 / 1000;
    const day = kw * hoursPerDay;
    const kwhYear = day * daysPerWeek * (365 / 7);
    return {
      monthly: (kwhYear * rate) / 12,
      daily: day * rate,
      weekly: day * daysPerWeek * rate,
      yearly: kwhYear * rate,
      hourly: kw * rate,
      kwhMonth: kwhYear / 12,
      kwhYear,
    };
  },
  examples: [
    {
      title: 'Space heater',
      inputs: { watts: 1500, hoursPerDay: 6, rate: 0.17 },
      outputs: { daily: 1.53, weekly: 10.71, yearly: 558.45, monthly: 46.5375, kwhYear: 3285 },
    },
    {
      title: 'Ten LED bulbs',
      inputs: { watts: 10, hoursPerDay: 5, rate: 0.2, count: 10 },
      outputs: { daily: 0.1, hourly: 0.02 },
    },
    {
      title: 'Weekday use with cycling',
      inputs: { watts: 2000, hoursPerDay: 8, rate: 0.25, daysPerWeek: 5, dutyCycle: 50 },
      outputs: { daily: 2, weekly: 10 },
    },
  ],
});
