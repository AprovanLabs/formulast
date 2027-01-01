import { check, defineFormula, f, round } from 'formulast';

export default defineFormula({
  title: 'Waist-to-height ratio',
  summary: 'Compares your waist measurement with your height using the NICE ranges.',
  about:
    'Waist-to-height ratio is a quick screening measure of fat carried around the middle. Measure midway between the bottom of your ribs and the top of your hips, after breathing out normally. The UK’s NICE guideline uses the same ranges for adults of any sex or ethnicity with a BMI under 35, including muscular adults. It gives no range below 0.4, and the measure does not apply during pregnancy.',
  tags: [
    'whtr',
    'waist',
    'waist circumference',
    'belly fat',
    'body shape',
    'nice',
    'height',
    'how big should my waist be',
  ],
  equation: 'ratio = waist ÷ height, in the same units',
  sources: [
    {
      title:
        'NICE guideline NG246, Identifying and assessing overweight, obesity and central adiposity',
      url: 'https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity',
    },
  ],
  caution:
    'A general screening measure for adults. It cannot diagnose anything. Talk to a clinician about what your result means for you.',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'cm',
      options: { cm: 'Centimeters', in: 'Inches' },
    }),
    waist: f.number({
      label: 'Waist',
      unit: 'cm',
      min: 15,
      max: 250,
      follows: { units: { in: { unit: 'in' } } },
    }),
    height: f.number({
      label: 'Height',
      min: 40,
      max: 250,
      unit: 'cm',
      follows: { units: { in: { unit: 'in', help: 'Total inches: 5 ft 10 in is 70.' } } },
    }),
  },
  outputs: {
    ratio: f.number({ label: 'Waist-to-height ratio', decimals: 2 }),
    range: f.text({ label: 'NICE range' }),
    halfHeight: f.text({ label: 'Half your height' }),
  },
  compute: ({ units, waist, height }) => {
    const ratio = waist / height;
    check(
      ratio >= 0.25 && ratio <= 1.2,
      'Check that waist and height use the same units.',
      'waist',
    );
    return {
      ratio,
      range:
        ratio < 0.4
          ? 'Below 0.4: outside the NICE ranges'
          : ratio < 0.5
            ? 'Healthy (0.4–0.49)'
            : ratio < 0.6
              ? 'Increased (0.5–0.59)'
              : 'High (0.6 or more)',
      halfHeight: `${round(height / 2, 1)} ${units}`,
    };
  },
  examples: [
    {
      title: 'In centimeters',
      inputs: { waist: 80, height: 175 },
      outputs: { ratio: 0.4571, range: 'Healthy (0.4–0.49)', halfHeight: '87.5 cm' },
      tolerance: 0.0001,
    },
    {
      title: 'NICE example in inches',
      inputs: { units: 'in', waist: 38, height: 67 },
      outputs: { ratio: 0.567, range: 'Increased (0.5–0.59)' },
      tolerance: 0.001,
    },
    {
      title: 'At the 0.6 boundary',
      inputs: { waist: 102, height: 170 },
      outputs: { ratio: 0.6, range: 'High (0.6 or more)' },
    },
  ],
  refusals: [{ inputs: { waist: 34, height: 175 }, message: 'same units' }],
});
