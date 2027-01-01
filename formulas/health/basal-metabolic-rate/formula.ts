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
  harris,
  heightField,
  KJ_PER_KCAL,
  katch,
  methodField,
  mifflin,
  restingEnergy,
  sexField,
  weightField,
} from '../_shared/body';

export default defineFormula({
  title: 'Basal metabolic rate',
  summary: 'Estimates the energy your body uses at complete rest over a day.',
  about:
    'Basal metabolic rate is the energy an adult body spends keeping itself running while fully at rest, before any movement or digestion. Mifflin–St Jeor is the usual first choice. The revised Harris–Benedict equation tends to read a little higher, and Katch–McArdle uses lean mass when you know your body fat. Comparing the equations shows how much they disagree. None of them accounts for pregnancy, illness, or unusual body composition.',
  tags: [
    'bmr',
    'rmr',
    'resting metabolic rate',
    'metabolism',
    'calories',
    'mifflin st jeor',
    'harris benedict',
    'katch mcardle',
    'what is my bmr',
  ],
  equation: ENERGY_EQUATIONS,
  sources: ENERGY_SOURCES,
  caution: ENERGY_CAUTION,
  inputs: {
    units: bodyUnits(),
    sex: sexField(),
    age: ageField(),
    height: heightField(),
    weight: weightField(),
    method: methodField(),
    bodyFat: bodyFatField(true),
  },
  outputs: {
    bmr: f.number({ label: 'Energy used at rest', unit: 'kcal/day', decimals: 0 }),
    kilojoules: f.number({ label: 'In kilojoules', unit: 'kJ/day', decimals: 0 }),
    perHour: f.number({ label: 'Per hour', unit: 'kcal', decimals: 0 }),
    mifflinEstimate: f.number({ label: 'Mifflin–St Jeor', unit: 'kcal/day', decimals: 0 }),
    harrisEstimate: f.number({ label: 'Harris–Benedict (revised)', unit: 'kcal/day', decimals: 0 }),
    katchEstimate: f.optional(f.number({ label: 'Katch–McArdle', unit: 'kcal/day', decimals: 0 })),
  },
  compute: ({ units, sex, age, height, weight, method, bodyFat }) => {
    const metric = units === 'metric';
    const cm = bodyCm(height, metric);
    const kg = bodyKg(weight, metric);
    const male = sex === 'male';
    const bmr = restingEnergy(method, kg, cm, age, male, bodyFat);
    return {
      bmr,
      kilojoules: bmr * KJ_PER_KCAL,
      perHour: bmr / 24,
      mifflinEstimate: mifflin(kg, cm, age, male),
      harrisEstimate: harris(kg, cm, age, male),
      katchEstimate: bodyFat === null ? null : katch(kg * (1 - bodyFat / 100)),
    };
  },
  examples: [
    {
      title: 'Woman, 35',
      inputs: { sex: 'female', age: 35, height: 170, weight: 70 },
      outputs: { bmr: 1426.5, kilojoules: 5968.476, harrisEstimate: 1469.993, katchEstimate: null },
      tolerance: 0.01,
    },
    {
      title: 'Man in imperial units',
      inputs: { units: 'imperial', sex: 'male', age: 40, height: 70, weight: 180 },
      outputs: { bmr: 1732.72, harrisEstimate: 1808.36 },
      tolerance: 0.01,
    },
    {
      title: 'From lean mass',
      inputs: { sex: 'male', age: 30, height: 180, weight: 80, method: 'katch', bodyFat: 20 },
      outputs: { bmr: 1752.4, mifflinEstimate: 1780, harrisEstimate: 1853.632 },
      tolerance: 0.01,
    },
  ],
  refusals: [
    {
      inputs: { sex: 'male', age: 30, height: 180, weight: 80, method: 'katch' },
      message: 'body fat',
    },
  ],
});
