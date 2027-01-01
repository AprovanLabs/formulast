import { check, f } from 'formulast';

export const KG_PER_LB = 0.45359237;
export const KJ_PER_KCAL = 4.184;

export const bodyUnits = () =>
  f.choice({
    label: 'Units',
    default: 'metric',
    options: { metric: 'Metric (cm, kg)', imperial: 'Imperial (in, lb)' },
  });

export const massUnits = (when?: Record<string, string>) =>
  f.choice({
    label: when ? 'Weight unit' : 'Units',
    default: 'kg',
    when,
    options: { kg: 'Kilograms', lb: 'Pounds' },
  });

/** Kilograms, or pounds when `units` says so. */
export const mass = { unit: 'kg', follows: { units: { lb: { unit: 'lb' } } } };

export const sexField = () =>
  f.choice({
    label: 'Sex used by the equation',
    options: { female: 'Female', male: 'Male' },
    help: 'The published equations were fitted separately for women and men.',
  });

export const ageField = () => f.integer({ label: 'Age', unit: 'years', min: 18, max: 100 });

export const heightField = () =>
  f.number({
    label: 'Height',
    unit: 'cm',
    min: 48,
    max: 250,
    follows: { units: { imperial: { unit: 'in', help: 'Total inches: 5 ft 10 in is 70.' } } },
  });

export const weightField = (imperial = 'imperial') =>
  f.number({
    label: 'Body weight',
    unit: 'kg',
    min: 30,
    max: 660,
    follows: { units: { [imperial]: { unit: 'lb' } } },
  });

/** Body weight in kilograms, within adult bounds. */
export function bodyKg(weight: number, metric: boolean, field = 'weight') {
  const kg = metric ? weight : weight * KG_PER_LB;
  check(
    kg >= 30 && kg <= 300,
    metric
      ? 'Enter a body weight between 30 and 300 kg.'
      : 'Enter a body weight between 67 and 660 lb.',
    field,
  );
  return kg;
}

export function bodyCm(height: number, metric: boolean) {
  const cm = metric ? height : height * 2.54;
  check(
    cm >= 120 && cm <= 250,
    metric ? 'Enter a height between 120 and 250 cm.' : 'Enter a height between 48 and 98 inches.',
    'height',
  );
  return cm;
}

/** Mifflin–St Jeor resting energy, kcal per day. */
export const mifflin = (kg: number, cm: number, age: number, male: boolean) =>
  10 * kg + 6.25 * cm - 5 * age + (male ? 5 : -161);

/** Harris–Benedict as revised by Roza and Shizgal, kcal per day. */
export const harris = (kg: number, cm: number, age: number, male: boolean) =>
  male
    ? 88.362 + 13.397 * kg + 4.799 * cm - 5.677 * age
    : 447.593 + 9.247 * kg + 3.098 * cm - 4.33 * age;

/** Katch–McArdle resting energy from lean mass, kcal per day. */
export const katch = (leanKg: number) => 370 + 21.6 * leanKg;

export const bodyFatField = (compare = false) =>
  f.optional(
    f.percent({
      label: 'Body fat',
      min: 3,
      max: 60,
      advanced: true,
      when: compare ? undefined : { method: 'katch' },
      help: compare
        ? 'Adds a Katch–McArdle estimate, which works from lean mass.'
        : 'Katch–McArdle works from lean mass.',
    }),
  );

export const methodField = () =>
  f.choice({
    label: 'Equation',
    default: 'mifflin',
    advanced: true,
    options: {
      mifflin: 'Mifflin–St Jeor',
      harris: 'Harris–Benedict (revised 1984)',
      katch: 'Katch–McArdle (needs body fat)',
    },
  });

export function restingEnergy(
  method: 'mifflin' | 'harris' | 'katch',
  kg: number,
  cm: number,
  age: number,
  male: boolean,
  bodyFat: number | null,
) {
  if (method === 'mifflin') return mifflin(kg, cm, age, male);
  if (method === 'harris') return harris(kg, cm, age, male);
  check(bodyFat !== null, 'Enter body fat to use the Katch–McArdle equation.', 'bodyFat');
  return katch(kg * (1 - bodyFat / 100));
}

export const ENERGY_SOURCES = [
  {
    title: 'Mifflin et al. (1990), A new predictive equation for resting energy expenditure',
    url: 'https://doi.org/10.1093/ajcn/51.2.241',
  },
  {
    title: 'Roza and Shizgal (1984), The Harris Benedict equation reevaluated',
    url: 'https://doi.org/10.1093/ajcn/40.1.168',
  },
  { title: 'McArdle, Katch and Katch, Exercise Physiology (Katch–McArdle equation)' },
];

export const ENERGY_EQUATIONS =
  'Mifflin–St Jeor = 10 × kg + 6.25 × cm − 5 × age + 5 (men) or − 161 (women)\nHarris–Benedict, men = 88.362 + 13.397 × kg + 4.799 × cm − 5.677 × age\nHarris–Benedict, women = 447.593 + 9.247 × kg + 3.098 × cm − 4.330 × age\nKatch–McArdle = 370 + 21.6 × lean mass (kg)';

export const ENERGY_CAUTION =
  'A rough population estimate for healthy adults. Individual needs vary widely. Ask a doctor or dietitian before making big changes to how you eat.';
