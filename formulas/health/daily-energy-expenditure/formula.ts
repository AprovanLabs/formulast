import { defineFormula, f } from 'formulast';
import {
  ageField,
  bodyCm,
  bodyFatField,
  bodyKg,
  bodyUnits,
  ENERGY_CAUTION,
  ENERGY_EQUATIONS,
  ENERGY_SOURCES,
  heightField,
  KJ_PER_KCAL,
  methodField,
  restingEnergy,
  sexField,
  weightField,
} from '../_shared/body';

const LEVELS = {
  sedentary: ['Mostly sitting', 'Mostly sitting, little exercise', 1.2],
  light: ['Lightly active', 'Light exercise 1–3 days a week', 1.375],
  moderate: ['Moderately active', 'Moderate exercise 3–5 days a week', 1.55],
  very: ['Very active', 'Hard exercise 6–7 days a week', 1.725],
  extra: ['Extremely active', 'Hard daily training or physical job', 1.9],
} as const;
type Level = keyof typeof LEVELS;
const keys = Object.keys(LEVELS) as Level[];

export default defineFormula({
  title: 'Daily energy expenditure',
  summary: 'Estimates total daily energy expenditure from resting metabolism and activity level.',
  about:
    'Total daily energy expenditure, or TDEE, scales resting metabolism by a factor for how active you are. The five factors from 1.2 to 1.9 are a long-standing convention, and choosing between neighboring levels moves the answer by a couple of hundred calories. Treat the result as a starting point for an adult and judge it against how you feel and how your weight trends over several weeks.',
  tags: [
    'tdee',
    'maintenance calories',
    'calories',
    'energy needs',
    'activity level',
    'metabolism',
    'bmr',
    'how many calories do i burn',
  ],
  equation: `TDEE = resting energy × activity factor (1.2, 1.375, 1.55, 1.725, or 1.9)\n${ENERGY_EQUATIONS}`,
  sources: ENERGY_SOURCES,
  caution: ENERGY_CAUTION,
  inputs: {
    units: bodyUnits(),
    sex: sexField(),
    age: ageField(),
    height: heightField(),
    weight: weightField(),
    activity: f.choice({
      label: 'Activity level',
      default: 'moderate',
      options: Object.fromEntries(keys.map((k) => [k, LEVELS[k][1]])) as Record<Level, string>,
    }),
    method: methodField(),
    bodyFat: bodyFatField(),
  },
  outputs: {
    tdee: f.number({ label: 'Daily energy used', unit: 'kcal/day', decimals: 0 }),
    kilojoules: f.number({ label: 'In kilojoules', unit: 'kJ/day', decimals: 0 }),
    resting: f.number({ label: 'At rest', unit: 'kcal/day', decimals: 0 }),
    active: f.number({ label: 'From activity and digestion', unit: 'kcal/day', decimals: 0 }),
    levels: f.table({
      label: 'Every activity level',
      columns: {
        level: f.text({ label: 'Activity' }),
        factor: f.number({ label: 'Factor', unit: '×' }),
        energy: f.number({ label: 'Energy', unit: 'kcal/day', decimals: 0 }),
      },
    }),
  },
  compute: ({ units, sex, age, height, weight, activity, method, bodyFat }) => {
    const metric = units === 'metric';
    const cm = bodyCm(height, metric);
    const kg = bodyKg(weight, metric);
    const resting = restingEnergy(method, kg, cm, age, sex === 'male', bodyFat);
    const tdee = resting * LEVELS[activity][2];
    return {
      tdee,
      kilojoules: tdee * KJ_PER_KCAL,
      resting,
      active: tdee - resting,
      levels: keys.map((k) => ({
        level: LEVELS[k][0],
        factor: LEVELS[k][2],
        energy: resting * LEVELS[k][2],
      })),
    };
  },
  examples: [
    {
      title: 'Moderately active',
      inputs: { sex: 'female', age: 35, height: 170, weight: 70 },
      outputs: { tdee: 2211.08, kilojoules: 9251.14, resting: 1426.5 },
      tolerance: 0.01,
    },
    {
      title: 'Desk job, imperial units',
      inputs: {
        units: 'imperial',
        sex: 'male',
        age: 40,
        height: 70,
        weight: 180,
        activity: 'sedentary',
      },
      outputs: { tdee: 2079.26 },
      tolerance: 0.01,
    },
    {
      title: 'Athlete using lean mass',
      inputs: {
        sex: 'male',
        age: 30,
        height: 180,
        weight: 80,
        activity: 'very',
        method: 'katch',
        bodyFat: 20,
      },
      outputs: { tdee: 3022.89, resting: 1752.4 },
      tolerance: 0.01,
    },
  ],
});
