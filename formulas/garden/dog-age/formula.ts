import { check, defineFormula, f } from 'formulast';

const CHART: Record<string, number[]> = {
  small: [15, ...Array.from({ length: 19 }, (_, i) => 24 + 4 * i)],
  medium: [15, 24, 28, 33, 37, 42, 47, 51, 56, 60, 65, 69, 74, 78, 83, 87, 92, 96, 101, 105],
  large: [15, 24, 30, 35, 40, 45, 50, 55, 61, 66, 72, 77, 82, 88, 93, 99, 104, 109, 115, 120],
  giant: [15, 24, 32, 37, 42, 49, 56, 64, 71, 78, 86, 93, 101, 108, 115, 123],
};
const SENIOR: Record<string, number> = { small: 11, medium: 10, large: 8, giant: 7 };

export default defineFormula({
  title: 'Dog age in human years',
  summary: 'Estimates a dog’s age in human years from its age and adult size.',
  about:
    'Dogs mature quickly in their first two years, and large dogs age faster than small ones afterward, so multiplying by seven misleads. The main figure comes from a widely used veterinary chart grouped by adult weight, interpolated between whole years. Two other estimates are shown for comparison: the general 15-9-5 guideline and a formula fitted to DNA methylation in Labrador retrievers. No conversion is exact, and individual dogs vary.',
  tags: [
    'dog years',
    'dog age',
    'human years',
    'canine',
    'pet',
    'senior dog',
    'puppy',
    'how old is my dog',
  ],
  equation:
    'general = 15 for year 1, + 9 for year 2, + 5 for each later year\nepigenetic = 16 × ln(age) + 31',
  sources: [
    {
      title:
        'Eldredge et al., Dog Owner’s Home Veterinary Handbook, 4th ed. (2007), age chart by size',
    },
    {
      title: 'American Kennel Club, How to Calculate Dog Years to Human Years',
      url: 'https://www.akc.org/expert-advice/health/how-to-calculate-dog-years-to-human-years/',
    },
    {
      title:
        'Wang et al. (2020), Quantitative Translation of Dog-to-Human Aging by Conserved Remodeling of the DNA Methylome, Cell Systems',
      url: 'https://doi.org/10.1016/j.cels.2020.06.006',
    },
    { title: 'Siegal (ed.), UC Davis School of Veterinary Medicine Book of Dogs (1995), ch. 5' },
  ],
  caution:
    'A rough comparison for curiosity. Ask a veterinarian about your dog’s health and care needs.',
  chart: {
    type: 'line',
    table: 'curve',
    x: 'dogYears',
    y: ['bySize', 'general', 'epigenetic'],
    title: 'Human years over a dog’s life',
  },
  inputs: {
    age: f.number({ label: 'Dog’s age', unit: 'years', min: 1, max: 20, step: 0.5 }),
    size: f.choice({
      label: 'Adult size',
      options: {
        small: 'Small (up to 20 lb / 9 kg)',
        medium: 'Medium (21–50 lb / 10–23 kg)',
        large: 'Large (51–90 lb / 23–41 kg)',
        giant: 'Giant (over 90 lb / 41 kg)',
      },
    }),
  },
  outputs: {
    humanYears: f.number({ label: 'Age in human years', decimals: 0 }),
    generalRule: f.number({ label: 'General 15-9-5 guideline', decimals: 0 }),
    epigeneticAge: f.number({ label: 'Epigenetic estimate', decimals: 0 }),
    seniorFrom: f.number({ label: 'Often considered senior from about', unit: 'years' }),
    curve: f.table({
      label: 'Age table',
      columns: {
        dogYears: f.integer({ label: 'Dog years' }),
        bySize: f.number({ label: 'By size' }),
        general: f.number({ label: 'General' }),
        epigenetic: f.number({ label: 'Epigenetic', decimals: 0 }),
      },
    }),
  },
  compute: ({ age, size }) => {
    const t = CHART[size];
    check(age <= t.length, `The chart for giant dogs stops at ${t.length} years.`, 'age');
    const i = Math.min(Math.floor(age), t.length - 1);
    const general = (a: number) => (a <= 2 ? 15 + 9 * (a - 1) : 24 + 5 * (a - 2));
    const epi = (a: number) => 16 * Math.log(a) + 31;
    return {
      humanYears: t[i - 1] + (t[i] - t[i - 1]) * (age - i),
      generalRule: general(age),
      epigeneticAge: epi(age),
      seniorFrom: SENIOR[size],
      curve: t.map((v, j) => ({
        dogYears: j + 1,
        bySize: v,
        general: general(j + 1),
        epigenetic: epi(j + 1),
      })),
    };
  },
  examples: [
    {
      title: '5-year-old medium dog',
      inputs: { age: 5, size: 'medium' },
      outputs: { humanYears: 37, generalRule: 39, epigeneticAge: 56.751 },
      tolerance: 0.001,
    },
    {
      title: '10-year-old small dog',
      inputs: { age: 10, size: 'small' },
      outputs: { humanYears: 56, generalRule: 64, epigeneticAge: 67.841 },
      tolerance: 0.001,
    },
    {
      title: 'Large dog, 8½ years',
      inputs: { age: 8.5, size: 'large' },
      outputs: { humanYears: 58, generalRule: 56.5 },
    },
    {
      title: 'Oldest age on the giant chart',
      inputs: { age: 16, size: 'giant' },
      outputs: { humanYears: 123 },
    },
  ],
  refusals: [{ inputs: { age: 18, size: 'giant' }, message: '16 years' }],
});
