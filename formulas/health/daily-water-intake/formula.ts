import { defineFormula, f } from 'formulast';
import { massField, per, systemField, toKg } from '../_shared/fitness';

export default defineFormula({
  title: 'Daily water intake',
  summary: 'Gives a rough daily fluid intake from body weight and time spent exercising.',
  about:
    'A common rule of thumb for adults is 30 to 35 milliliters of fluid per kilogram of body weight each day. Exercise adds roughly 0.4 to 0.8 liters per hour, depending on heat and how much you sweat. All drinks count, and food typically supplies about a fifth of total water. Thirst and pale yellow urine are good everyday guides. Drinking far beyond thirst during long exercise can be dangerous.',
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
  equation: 'baseline = body weight (kg) × 30 to 35 mL\nexercise = hours × 0.4 to 0.8 L',
  sources: [
    {
      title: 'Sawka et al. (2007), ACSM position stand: exercise and fluid replacement',
      url: 'https://doi.org/10.1249/mss.0b013e31802ca597',
    },
    {
      title: 'EFSA (2010), Scientific opinion on dietary reference values for water',
      url: 'https://doi.org/10.2903/j.efsa.2010.1459',
    },
  ],
  caution:
    'A rough guide for healthy adults. If you have heart or kidney disease, take diuretics, or were told to limit fluids, follow your doctor’s advice.',
  inputs: {
    units: systemField(),
    weight: massField(),
    exercise: f.number({ label: 'Exercise per day', unit: 'min', min: 0, max: 600, default: 30 }),
  },
  outputs: {
    total: f.number({ label: 'Daily fluid', ...per('L', 'fl oz'), decimals: 1 }),
    low: f.number({ label: 'Low end', ...per('L', 'fl oz'), decimals: 1 }),
    high: f.number({ label: 'High end', ...per('L', 'fl oz'), decimals: 1 }),
    glasses: f.number({
      label: 'Glasses of 250 mL',
      decimals: 1,
      follows: { units: { imperial: { label: 'Cups of 8 fl oz' } } },
    }),
    baseline: f.number({ label: 'From body weight', ...per('L', 'fl oz'), decimals: 1 }),
    extra: f.number({ label: 'For exercise', ...per('L', 'fl oz'), decimals: 1 }),
  },
  compute: ({ units, weight, exercise }) => {
    const kg = toKg(weight, units);
    const h = exercise / 60;
    const metric = units === 'metric';
    const k = metric ? 1 : 1000 / 29.5735295625;
    const base = kg * 0.0325;
    const extra = h * 0.6;
    const total = (base + extra) * k;
    return {
      total,
      low: (kg * 0.03 + h * 0.4) * k,
      high: (kg * 0.035 + h * 0.8) * k,
      glasses: metric ? total * 4 : total / 8,
      baseline: base * k,
      extra: extra * k,
    };
  },
  examples: [
    {
      title: '70 kg with half an hour of exercise',
      inputs: { weight: 70 },
      outputs: { baseline: 2.275, extra: 0.3, total: 2.575, low: 2.3, high: 2.85, glasses: 10.3 },
    },
    {
      title: 'Rest day',
      inputs: { weight: 60, exercise: 0 },
      outputs: { total: 1.95, low: 1.8, high: 2.1 },
    },
    {
      title: 'Pounds and fluid ounces',
      inputs: { units: 'imperial', weight: 180, exercise: 60 },
      outputs: { total: 110.0144424, extra: 20.28841362 },
    },
  ],
});
