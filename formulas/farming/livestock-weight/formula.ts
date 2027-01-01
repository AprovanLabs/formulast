import { defineFormula, f } from 'formulast';
import { KG_PER_LB, measure, result, units } from '../_shared/common';

export default defineFormula({
  title: 'Livestock weight',
  summary:
    'Estimates the weight of a cow, horse, sheep, goat, or pig from heart girth and body length.',
  about:
    'Gives a working weight when there is no scale on hand. Wrap a tape around the body just behind the front legs for heart girth, and measure body length from the point of the shoulder to the point of the rump. On pigs, measure length from between the ears along the back to the base of the tail. Press through the wool on sheep. Each kind of animal has its own divisor, and pigs under 150 lb get 7 lb added. Breed, condition, pregnancy, and a full gut can put the estimate off by several percent, so use a scale when the exact weight matters.',
  tags: [
    'livestock',
    'heart girth',
    'weight tape',
    'horse weight',
    'cattle weight',
    'how much does my horse weigh',
    'how much does my cow weigh',
    'pig weight',
  ],
  equation: 'weight (lb) = girth² × length ÷ divisor\n(girth and length in inches)',
  sources: [
    {
      title: 'Oregon State University Extension: Weight Calculator',
      url: 'https://extension.oregonstate.edu/sites/extd8/files/documents/51006/weightcalculator.pdf',
    },
    {
      title: 'University of Arizona Cooperative Extension: How Much Does Your Animal Weigh?',
      url: 'https://cales.arizona.edu/backyards/sites/cals.arizona.edu.backyards/files/p11-12.pdf',
    },
  ],
  inputs: {
    animal: f.choice({
      label: 'Animal',
      options: {
        cattle: 'Cattle',
        horse: 'Adult horse',
        yearling: 'Yearling horse',
        weanling: 'Weanling horse',
        sheep: 'Sheep or goat',
        pig: 'Pig',
      },
    }),
    units: units(),
    girth: measure(
      'in',
      'cm',
      {
        label: 'Heart girth',
        min: 10,
        max: 130,
        help: 'Around the body just behind the front legs.',
      },
      { min: 25, max: 330 },
    ),
    length: measure(
      'in',
      'cm',
      {
        label: 'Body length',
        min: 10,
        max: 120,
        help: 'Point of the shoulder to point of the rump. For pigs, from between the ears to the base of the tail.',
      },
      { min: 25, max: 300 },
    ),
    divisor: f.number({
      label: 'Divisor',
      min: 200,
      max: 500,
      default: 300,
      advanced: true,
      help: 'The constant for this kind of animal, applied to measurements in inches.',
      follows: {
        animal: {
          horse: { default: 330 },
          yearling: { default: 301 },
          weanling: { default: 280 },
          pig: { default: 400 },
        },
      },
    }),
  },
  outputs: {
    weight: result('Estimated weight', 'lb', 'kg', 0),
    other: result('Estimated weight in other units', 'kg', 'lb', 0),
  },
  compute: ({ animal, units, girth, length, divisor }) => {
    const k = units === 'us' ? 1 : 1 / 2.54;
    let lb = ((girth * k) ** 2 * (length * k)) / divisor;
    if (animal === 'pig' && lb < 150) lb += 7;
    const kg = lb * KG_PER_LB;
    return units === 'us' ? { weight: lb, other: kg } : { weight: kg, other: lb };
  },
  examples: [
    {
      title: 'Beef cow',
      inputs: { animal: 'cattle', girth: 76, length: 66 },
      outputs: { weight: 1270.72, other: 576.3888964 },
    },
    {
      title: 'Adult horse',
      inputs: { animal: 'horse', girth: 70, length: 65 },
      outputs: { weight: 965.1515 },
    },
    {
      title: 'Sheep',
      inputs: { animal: 'sheep', girth: 35, length: 30 },
      outputs: { weight: 122.5 },
    },
    {
      title: 'Adult pig',
      inputs: { animal: 'pig', girth: 45, length: 54 },
      outputs: { weight: 273.375 },
    },
    {
      title: 'Young pig under 150 lb',
      inputs: { animal: 'pig', girth: 34, length: 40 },
      outputs: { weight: 122.6 },
    },
    {
      title: 'Yearling horse in centimeters',
      inputs: { animal: 'yearling', units: 'metric', girth: 150, length: 130 },
      outputs: { weight: 268.9824627, other: 593.0048222 },
    },
    {
      title: 'Weanling horse',
      inputs: { animal: 'weanling', girth: 52, length: 48 },
      outputs: { weight: 463.5428571 },
    },
  ],
});
