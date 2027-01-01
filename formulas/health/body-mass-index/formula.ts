import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Body mass index',
  summary: 'Calculates adult BMI from height and weight and places it in the standard ranges.',
  about:
    'Body mass index relates weight to height. It is a rough screening measure for adults and does not distinguish muscle from fat, so it can mislead for athletes, older adults, and during pregnancy. Children are assessed on age-specific charts instead. The ranges follow the World Health Organization’s adult classification.',
  tags: ['bmi', 'weight', 'height', 'body weight', 'quetelet'],
  equation: 'BMI = weight (kg) ÷ height (m)²',
  sources: [
    {
      title: 'World Health Organization, Obesity and overweight',
      url: 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight',
    },
  ],
  caution:
    'General information for adults, not medical advice. Talk to a clinician about what your result means.',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Metric (cm, kg)', imperial: 'Imperial (in, lb)' },
    }),
    height: f.number({
      label: 'Height',
      unit: 'cm',
      min: 20,
      max: 280,
      follows: { units: { imperial: { unit: 'in', help: 'Total inches: 5 ft 10 in is 70.' } } },
    }),
    weight: f.number({
      label: 'Weight',
      unit: 'kg',
      min: 10,
      max: 1400,
      follows: { units: { imperial: { unit: 'lb' } } },
    }),
  },
  outputs: {
    bmi: f.number({ label: 'BMI', unit: 'kg/m²', decimals: 1 }),
    category: f.text({ label: 'Category' }),
    healthyRange: f.text({ label: 'Weight for BMI 18.5–24.9' }),
  },
  compute: ({ units, height, weight }) => {
    const metric = units === 'metric';
    const m = metric ? height / 100 : height * 0.0254;
    const kg = metric ? weight : weight * 0.45359237;
    check(
      m >= 0.5 && m <= 2.8,
      metric
        ? 'Enter a height between 50 and 280 cm.'
        : 'Enter a height between 20 and 110 inches.',
      'height',
    );
    check(kg >= 10 && kg <= 650, 'Check the weight and the units.', 'weight');
    const bmi = kg / (m * m);
    const back = (b: number) => Math.round(((b * m * m) / (metric ? 1 : 0.45359237)) * 10) / 10;
    return {
      bmi,
      category:
        bmi < 18.5
          ? 'Underweight'
          : bmi < 25
            ? 'Healthy weight'
            : bmi < 30
              ? 'Overweight'
              : 'Obesity',
      healthyRange: `${back(18.5)}–${back(24.9)} ${metric ? 'kg' : 'lb'}`,
    };
  },
  examples: [
    {
      title: 'Metric',
      inputs: { height: 175, weight: 70 },
      outputs: { bmi: 22.857, category: 'Healthy weight', healthyRange: '56.7–76.3 kg' },
      tolerance: 0.001,
    },
    {
      title: 'Imperial',
      inputs: { units: 'imperial', height: 70, weight: 190 },
      outputs: { bmi: 27.26, category: 'Overweight' },
      tolerance: 0.01,
    },
  ],
  refusals: [{ inputs: { units: 'imperial', height: 175, weight: 150 }, message: 'inches' }],
});
