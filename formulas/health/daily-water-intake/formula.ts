import { defineFormula, f } from 'formulast';
import { massField, per, systemField, toKg } from '../_shared/fitness';

// Liters per hour that keep a slow runner in cool weather from gaining weight.
const hourly = (kg: number) => (kg < 50 ? 0.008 * kg : Math.min(0.8, 0.4 + 0.01 * (kg - 50)));

export default defineFormula({
  title: 'Daily water intake',
  summary: 'Gives a rough daily fluid intake from body weight and time spent exercising.',
  about:
    'Daily needs come from a tapered rule that adds less for each kilogram above 20, so the estimate stays reasonable at high body weights. Food typically supplies about a fifth of that water, and the amount to drink leaves it out. All drinks count. Exercise adds 0.4 liters per hour at 50 kg, rising to 0.8 at 90 kg, following sports medicine guidance for marathon runners. That is a starting point for drinking to thirst. Heat, pace, and how much you sweat change it, and weighing yourself before and after a session gives a closer figure. The estimate stops at six hours of exercise. Thirst and pale yellow urine are good everyday guides.',
  tags: [
    'water intake',
    'how much water should i drink',
    'hydration',
    'daily water',
    'fluid intake',
    'water per day',
    'glasses of water',
    'ounces of water',
    'drinking water',
  ],
  equation:
    'baseline (L) = 1.5 + 0.015 × (body weight in kg − 20)\nexercise rate (L/h) = 0.4 + 0.01 × (kg − 50), at most 0.8; below 50 kg, 0.008 × kg\nto drink = 0.8 × baseline + hours × exercise rate\ntotal water = baseline + hours × exercise rate',
  sources: [
    {
      title: 'Sawka et al. (2007), ACSM position stand: exercise and fluid replacement',
      url: 'https://doi.org/10.1249/mss.0b013e31802ca597',
    },
    {
      title: 'EFSA (2010), Scientific opinion on dietary reference values for water',
      url: 'https://doi.org/10.2903/j.efsa.2010.1459',
    },
    {
      title: 'Chidester and Spangler (1997), Fluid intake in the institutionalized elderly',
      url: 'https://doi.org/10.1016/S0002-8223(97)00011-4',
    },
  ],
  caution:
    'A rough guide for healthy adults. Drinking far beyond thirst during long exercise can be dangerous. If you have heart or kidney disease, take diuretics, or were told to limit fluids, follow your doctor’s advice.',
  inputs: {
    units: systemField(),
    weight: massField(),
    exercise: f.number({
      label: 'Exercise per day',
      unit: 'min',
      min: 0,
      max: 360,
      default: 30,
      help: 'Up to 6 hours. Longer efforts need a personal plan.',
    }),
  },
  outputs: {
    drinks: f.number({ label: 'Fluid to drink per day', ...per('L', 'fl oz'), decimals: 1 }),
    glasses: f.number({
      label: 'Glasses of 250 mL',
      decimals: 1,
      follows: { units: { imperial: { label: 'Cups of 8 fl oz' } } },
    }),
    note: f.optional(f.text({ label: 'Note' })),
    total: f.number({
      label: 'Total water, including food',
      ...per('L', 'fl oz'),
      decimals: 1,
    }),
    baseline: f.number({
      label: 'From body weight, including food',
      ...per('L', 'fl oz'),
      decimals: 1,
    }),
    extra: f.number({ label: 'For exercise', ...per('L', 'fl oz'), decimals: 1 }),
    rate: f.optional(
      f.number({ label: 'Rate during exercise', ...per('L/h', 'fl oz/h'), decimals: 2 }),
    ),
  },
  compute: ({ units, weight, exercise }) => {
    const kg = toKg(weight, units);
    const metric = units === 'metric';
    const k = metric ? 1 : 1000 / 29.5735295625;
    const base = 1.5 + 0.015 * (kg - 20);
    const rate = hourly(kg);
    const extra = (exercise / 60) * rate;
    const drinks = (0.8 * base + extra) * k;
    return {
      drinks,
      glasses: metric ? drinks * 4 : drinks / 8,
      note:
        exercise > 180
          ? 'Beyond 3 hours of exercise, small errors in drinking add up. Drink to thirst and avoid gaining weight during the effort, a sign of overdrinking that can lower blood sodium.'
          : null,
      total: (base + extra) * k,
      baseline: base * k,
      extra: extra * k,
      rate: exercise > 0 ? rate * k : null,
    };
  },
  examples: [
    {
      title: '70 kg with half an hour of exercise',
      inputs: { weight: 70 },
      outputs: {
        drinks: 2.1,
        glasses: 8.4,
        total: 2.55,
        baseline: 2.25,
        extra: 0.3,
        rate: 0.6,
        note: null,
      },
    },
    {
      title: 'Rest day',
      inputs: { weight: 60, exercise: 0 },
      outputs: { total: 2.1, drinks: 1.68, rate: null },
    },
    {
      title: 'Pounds and fluid ounces',
      inputs: { units: 'imperial', weight: 180, exercise: 60 },
      outputs: { drinks: 89.817679, total: 106.2154471, extra: 24.22660658 },
    },
    {
      title: 'A five-hour marathon',
      inputs: { weight: 50, exercise: 300 },
      outputs: {
        rate: 0.4,
        extra: 2,
        total: 3.95,
        note: 'Beyond 3 hours of exercise, small errors in drinking add up. Drink to thirst and avoid gaining weight during the effort, a sign of overdrinking that can lower blood sodium.',
      },
    },
    {
      title: 'Tapered at a higher body weight',
      inputs: { weight: 150, exercise: 0 },
      outputs: { total: 3.45, drinks: 2.76 },
    },
  ],
});
