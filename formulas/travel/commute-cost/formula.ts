import { defineFormula, f } from 'formulast';
import { economy, fuelFor, fuelPrice, inMiles, metric, system } from '../_shared/common';

export default defineFormula({
  title: 'Commute cost',
  summary: 'Totals the yearly money and time spent commuting and compares driving with transit.',
  about:
    'Counts fuel, wear on the car, tolls, and parking for every day you travel to work. Wear covers maintenance, tires, and mileage-related depreciation. Putting a price on your time shows the hidden cost of a long commute. Add a transit fare under more options to compare the two.',
  tags: [
    'commuting',
    'cost of driving',
    'transit vs driving',
    'work from home',
    'car expenses',
    'travel time',
    'what does my commute cost',
  ],
  equation:
    'trips per year = days per week × weeks per year\ndaily cost = round-trip fuel + wear + tolls and parking\nyearly cost = daily cost × trips per year',
  inputs: {
    units: system,
    distance: f.number({
      label: 'One-way distance',
      min: 0,
      max: 1000,
      ...inMiles,
    }),
    minutes: f.number({ label: 'One-way travel time', unit: 'min', min: 0, max: 600 }),
    daysPerWeek: f.number({ label: 'Days per week', min: 0, max: 7, default: 5 }),
    economy,
    price: fuelPrice,
    wear: f.money({
      label: 'Wear per mile',
      follows: metric({ label: 'Wear per km' }),
      min: 0,
      max: 100,
      default: 0.1,
      step: 0.01,
    }),
    dailyFees: f.money({ label: 'Tolls and parking per day', min: 0, max: 10000, default: 0 }),
    weeks: f.number({
      label: 'Working weeks per year',
      min: 1,
      max: 52,
      default: 48,
      advanced: true,
    }),
    timeValue: f.money({
      label: 'Value of an hour of your time',
      min: 0,
      max: 10000,
      default: 0,
      advanced: true,
    }),
    transitFare: f.optional(
      f.money({
        label: 'Transit cost per day',
        min: 0,
        max: 10000,
        advanced: true,
        help: 'Round-trip fare, or a monthly pass divided by commuting days.',
      }),
    ),
  },
  outputs: {
    yearly: f.money({ label: 'Cost per year' }),
    monthly: f.money({ label: 'Cost per month' }),
    daily: f.money({ label: 'Cost per day' }),
    fuelYearly: f.money({ label: 'Fuel per year' }),
    hoursYearly: f.number({ label: 'Time commuting per year', unit: 'h', decimals: 0 }),
    workdays: f.number({ label: 'Equivalent 8-hour workdays', decimals: 1 }),
    distanceYearly: f.number({
      label: 'Distance per year',
      decimals: 0,
      ...inMiles,
    }),
    withTime: f.money({ label: 'Yearly cost including your time' }),
    perDaySkipped: f.money({
      label: 'Yearly saving, one fewer day a week',
      help: 'What you save in a year by commuting one fewer day every week.',
    }),
    transitSaving: f.optional(
      f.money({ label: 'Yearly saving with transit', help: 'Negative when transit costs more.' }),
    ),
  },
  compute: (i) => {
    const trips = i.daysPerWeek * i.weeks;
    const round = i.distance * 2;
    const fuel = fuelFor(i.units, round, i.economy) * i.price;
    const daily = fuel + round * i.wear + i.dailyFees;
    const yearly = daily * trips;
    const hoursYearly = (i.minutes * 2 * trips) / 60;
    return {
      yearly,
      monthly: yearly / 12,
      daily,
      fuelYearly: fuel * trips,
      hoursYearly,
      workdays: hoursYearly / 8,
      distanceYearly: round * trips,
      withTime: yearly + hoursYearly * i.timeValue,
      perDaySkipped: daily * Math.min(1, i.daysPerWeek) * i.weeks,
      transitSaving: i.transitFare === null ? null : yearly - i.transitFare * trips,
    };
  },
  examples: [
    {
      title: 'Suburban drive',
      inputs: { distance: 15, minutes: 30, economy: 25, price: 3.5, wear: 0.1, dailyFees: 5 },
      // fuel 4.2 + wear 3 + fees 5 = 12.2 over 240 days
      outputs: {
        daily: 12.2,
        yearly: 2928,
        monthly: 244,
        fuelYearly: 1008,
        hoursYearly: 240,
        workdays: 30,
        perDaySkipped: 585.6,
      },
    },
    {
      title: 'Hybrid schedule against transit',
      inputs: {
        units: 'metric',
        distance: 20,
        minutes: 45,
        daysPerWeek: 3,
        weeks: 50,
        economy: 7.5,
        price: 2,
        wear: 0.05,
        timeValue: 20,
        transitFare: 6,
      },
      outputs: {
        daily: 8,
        yearly: 1200,
        hoursYearly: 225,
        withTime: 5700,
        transitSaving: 300,
        perDaySkipped: 400,
      },
    },
    {
      title: 'Saving from one fewer day each week',
      inputs: {
        distance: 10,
        minutes: 20,
        daysPerWeek: 4,
        weeks: 50,
        economy: 20,
        price: 4,
        wear: 0.1,
        dailyFees: 4,
      },
      // fuel 4 + wear 2 + fees 4 = 10 a day, once a week for 50 weeks
      outputs: { daily: 10, perDaySkipped: 500 },
    },
  ],
});
