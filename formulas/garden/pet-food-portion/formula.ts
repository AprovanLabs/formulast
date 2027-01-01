import { check, defineFormula, f } from 'formulast';
import { inUs, KG_PER_LB, span, unitsChoice } from '../_shared/garden-expansion';

const DOG = { neutered: 1.6, intact: 1.8, youngPuppy: 3, puppy: 2 };
const CAT = { neutered: 1.2, intact: 1.4, kitten: 2.5 };

const measure = {
  measure: {
    cup: { unit: 'cups', decimals: 2 },
    can: { unit: 'cans', decimals: 2 },
  },
};

export default defineFormula({
  title: 'Pet food portion',
  summary: 'Estimates daily calories and the amount of food to feed a healthy dog or cat.',
  about:
    'The estimate starts from resting energy, which depends on body weight, and multiplies it by a factor for the animal’s life stage and neuter status. The calorie content printed on the food label then turns calories into grams, cups, or cans. Treat the result as a starting point: healthy animals of the same weight can need up to 30% more or less, so weigh your pet regularly and adjust. Calories set aside for treats come out of the food portion. Use your pet’s current weight if it is in good body condition. Puppies and kittens grow quickly, so recalculate often. Working dogs, weight-loss plans, pregnancy, and nursing are outside this estimate.',
  tags: [
    'dog food',
    'cat food',
    'pet calories',
    'how much should i feed my dog',
    'how much to feed my cat',
    'kibble',
    'resting energy requirement',
    'feeding guide',
    'pet',
  ],
  equation:
    'resting energy (kcal/day) = 70 × (weight in kg)^0.75\ndaily calories = resting energy × factor\ndog: neutered 1.6, intact 1.8, puppy under 4 months 3, puppy 4 months or older 2\ncat: neutered 1.2, intact 1.4, kitten 2.5\nfood calories = daily calories × (1 − treat share)\nfood per day = food calories ÷ kcal per gram, cup, or can',
  sources: [
    {
      title: 'Merck Veterinary Manual, Nutritional Requirements of Small Animals',
      url: 'https://www.merckvetmanual.com/management-and-nutrition/nutrition-small-animals/nutritional-requirements-of-small-animals',
    },
    {
      title: 'WSAVA Global Nutrition Committee, Frequently Asked Questions & Myths',
      url: 'https://wsava.org/wp-content/uploads/2020/01/Frequently-Asked-Questions-and-Myths.pdf',
    },
  ],
  caution:
    'For healthy pets only. Ask a veterinarian about feeding for weight loss, illness, pregnancy, nursing, or a prescription diet, and if your pet gains or loses weight unexpectedly.',
  inputs: {
    animal: f.choice({ label: 'Animal', options: { dog: 'Dog', cat: 'Cat' }, default: 'dog' }),
    units: unitsChoice('kg', 'lb'),
    weight: f.number({
      label: 'Body weight',
      unit: 'kg',
      min: 0.5,
      max: 100,
      step: 0.5,
      follows: inUs('lb', { min: 1, max: 220, step: 1 }),
    }),
    dogStage: f.choice({
      label: 'Life stage',
      default: 'neutered',
      when: { animal: 'dog' },
      options: {
        neutered: 'Adult, spayed or neutered',
        intact: 'Adult, not neutered',
        youngPuppy: 'Puppy under 4 months',
        puppy: 'Puppy, 4 months to fully grown',
      },
    }),
    catStage: f.choice({
      label: 'Life stage',
      default: 'neutered',
      when: { animal: 'cat' },
      options: {
        neutered: 'Adult, spayed or neutered',
        intact: 'Adult, not neutered',
        kitten: 'Kitten',
      },
    }),
    measure: f.choice({
      label: 'Measure food in',
      default: 'grams',
      options: { grams: 'Grams', cup: 'Cups', can: 'Cans or pouches' },
    }),
    energy: f.number({
      label: 'Calories in the food',
      help: 'From the calorie statement on the label.',
      unit: 'kcal/kg',
      min: 400,
      max: 7000,
      step: 50,
      default: 3600,
      follows: {
        measure: {
          cup: { unit: 'kcal/cup', min: 100, max: 1000, step: 10, default: 380 },
          can: { unit: 'kcal/can', min: 20, max: 1500, step: 5, default: 100 },
        },
      },
    }),
    meals: f.integer({ label: 'Meals per day', min: 1, max: 8, default: 2 }),
    treats: f.percent({
      label: 'Share of calories from treats',
      help: 'Keep treats to about 10% of daily calories at most.',
      min: 0,
      max: 10,
      default: 0,
    }),
    pack: f.optional(
      f.number({
        label: 'Package size',
        help: 'Shows how long one package lasts.',
        unit: 'kg',
        min: 0.05,
        max: 50,
        advanced: true,
        follows: {
          measure: {
            cup: { unit: 'cups', min: 1, max: 500 },
            can: { unit: 'cans', min: 1, max: 500 },
          },
        },
      }),
    ),
  },
  outputs: {
    perDay: f.number({ label: 'Food per day', unit: 'g', decimals: 0, follows: measure }),
    perMeal: f.number({ label: 'Food per meal', unit: 'g', decimals: 0, follows: measure }),
    calories: f.number({ label: 'Total calories per day', unit: 'kcal', decimals: 0 }),
    treatCalories: f.optional(f.number({ label: 'Of which treats', unit: 'kcal', decimals: 0 })),
    range: f.text({
      label: 'Likely range between pets',
      help: '30% below to 30% above the estimate.',
    }),
    resting: f.number({ label: 'Resting energy per day', unit: 'kcal', decimals: 0 }),
    factor: f.number({ label: 'Life stage factor', unit: '×' }),
    lasts: f.optional(f.number({ label: 'One package lasts', unit: 'days', decimals: 0 })),
  },
  compute: (i) => {
    const us = i.units === 'us';
    const kg = us ? i.weight * KG_PER_LB : i.weight;
    if (i.animal === 'cat')
      check(
        i.weight <= (us ? 33 : 15),
        `Enter a cat’s weight of at most ${us ? '33 lb' : '15 kg'}.`,
        'weight',
      );
    const factor = i.animal === 'dog' ? DOG[i.dogStage] : CAT[i.catStage];
    const resting = 70 * kg ** 0.75;
    const calories = resting * factor;
    const treat = (calories * i.treats) / 100;
    const grams = i.measure === 'grams';
    const perDay = (calories - treat) / (grams ? i.energy / 1000 : i.energy);
    return {
      perDay,
      perMeal: perDay / i.meals,
      calories,
      treatCalories: i.treats > 0 ? treat : null,
      range: span(calories * 0.7, calories * 1.3, 'kcal'),
      resting,
      factor,
      lasts: i.pack === null ? null : (grams ? i.pack * 1000 : i.pack) / perDay,
    };
  },
  examples: [
    {
      title: '20 kg neutered dog on kibble',
      inputs: { weight: 20 },
      outputs: {
        resting: 662.0191,
        calories: 1059.2306,
        perDay: 294.2307,
        perMeal: 147.1154,
        range: '741–1,377 kcal',
        lasts: null,
        treatCalories: null,
      },
      tolerance: 0.001,
    },
    {
      title: '10 lb cat, cups and treats',
      inputs: {
        animal: 'cat',
        units: 'us',
        weight: 10,
        catStage: 'neutered',
        measure: 'cup',
        energy: 380,
        treats: 10,
      },
      outputs: {
        calories: 261.083,
        treatCalories: 26.1083,
        perDay: 0.6184,
        perMeal: 0.3092,
        range: '183–339 kcal',
      },
      tolerance: 0.001,
    },
    {
      title: '8 kg puppy under 4 months',
      inputs: { weight: 8, dogStage: 'youngPuppy', energy: 3900, meals: 3, pack: 12 },
      outputs: { factor: 3, calories: 998.934, perDay: 256.1369, perMeal: 85.379, lasts: 46.8499 },
      tolerance: 0.001,
    },
    {
      title: '2 kg kitten on wet food',
      inputs: {
        animal: 'cat',
        weight: 2,
        catStage: 'kitten',
        measure: 'can',
        energy: 100,
        meals: 4,
      },
      outputs: { calories: 294.3137, perDay: 2.9431, perMeal: 0.7358 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { animal: 'cat', weight: 20 }, message: '15 kg' }],
});
