import { defineFormula, f } from 'formulast';

// [cat months, human years] from International Cat Care.
const EARLY = [
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 4],
  [4, 6],
  [5, 8],
  [6, 10],
  [7, 12],
  [12, 15],
  [18, 21],
  [24, 24],
];

function human(months: number) {
  if (months >= 24) return 24 + (4 * (months - 24)) / 12;
  const i = EARLY.findIndex(([m]) => m > months);
  const [m0, h0] = EARLY[i - 1];
  const [m1, h1] = EARLY[i];
  return h0 + ((h1 - h0) * (months - m0)) / (m1 - m0);
}

const STAGES = [
  { from: 0, name: 'Kitten', span: 'Birth to under 1 year' },
  { from: 1, name: 'Young adult', span: '1 to under 7 years' },
  { from: 7, name: 'Mature adult', span: '7 to under 11 years' },
  { from: 11, name: 'Senior', span: '11 years and older' },
];
const stageAt = (years: number) => STAGES.filter((s) => years >= s.from).length - 1;

export default defineFormula({
  title: 'Cat age',
  summary: 'Converts a cat’s age into human years and names its life stage.',
  about:
    'Cats grow up fast: a one-year-old is roughly comparable to a 15-year-old person and a two-year-old to someone of 24. After that, each cat year counts as about four human years. Values between the chart’s points are interpolated. Life stages follow the 2021 AAHA/AAFP feline guidelines, which list mature adults as 7 to 10 years and seniors as over 10; here each stage begins on a birthday, so senior starts at 11. The guidelines suggest a checkup at least once a year, and at least every six months for seniors; kittens are usually seen more often. The comparison is approximate, and the boundaries between stages are not sharp.',
  tags: [
    'cat years',
    'cat age in human years',
    'how old is my cat',
    'feline life stages',
    'senior cat',
    'kitten age',
    'human years',
    'pet',
  ],
  equation:
    '6 months = 10, 1 year = 15, 2 years = 24 human years\nafter 2 years: human years = 24 + 4 × (cat years − 2)',
  sources: [
    {
      title: 'International Cat Care, How to tell your cat’s age in human years',
      url: 'https://icatcare.org/articles/how-to-tell-your-cats-age-in-human-years',
    },
    {
      title: '2021 AAHA/AAFP Feline Life Stage Guidelines, Feline Life Stage Definitions',
      url: 'https://www.aaha.org/resources/2021-aaha-aafp-feline-life-stage-guidelines/feline-life-stage-definitions/',
    },
  ],
  caution:
    'A rough comparison. Ask a veterinarian about your cat’s health and how often to come in for checkups.',
  chart: {
    type: 'line',
    table: 'chart',
    x: 'catYears',
    y: ['humanYears'],
    title: 'Human years over a cat’s life',
  },
  inputs: {
    years: f.integer({
      label: 'Cat’s age in whole years',
      unit: 'years',
      min: 0,
      max: 25,
      help: 'Up to 25 years, the end of the chart.',
    }),
    months: f.integer({
      label: 'Plus months',
      unit: 'months',
      min: 0,
      max: 11,
      default: 0,
      help: 'For a kitten, set years to 0 and enter the months here.',
    }),
  },
  outputs: {
    humanAge: f.number({ label: 'Age in human years', decimals: 0 }),
    stage: f.text({ label: 'Life stage' }),
    stageSpan: f.text({ label: 'Ages in this stage' }),
    next: f.optional(f.text({ label: 'Next life stage' })),
    checkups: f.optional(f.text({ label: 'Suggested checkups for adults' })),
    chart: f.table({
      label: 'Age chart',
      columns: {
        catYears: f.number({ label: 'Cat years' }),
        humanYears: f.number({ label: 'Human years' }),
        lifeStage: f.text({ label: 'Life stage' }),
      },
    }),
  },
  compute: ({ years, months }) => {
    const s = stageAt(years);
    const after = STAGES[s + 1];
    const points = [0, 3, 6, ...Array.from({ length: 25 }, (_, i) => (i + 1) * 12)];
    return {
      humanAge: human(years * 12 + months),
      stage: STAGES[s].name,
      stageSpan: STAGES[s].span,
      next: after ? `${after.name} at ${after.from} ${after.from === 1 ? 'year' : 'years'}` : null,
      checkups: s === 0 ? null : after ? 'At least once a year' : 'At least every 6 months',
      chart: points.map((m) => ({
        catYears: m / 12,
        humanYears: human(m),
        lifeStage: STAGES[stageAt(m / 12)].name,
      })),
    };
  },
  examples: [
    {
      title: '8-year-old cat',
      inputs: { years: 8 },
      outputs: { humanAge: 48, stage: 'Mature adult', next: 'Senior at 11 years' },
    },
    {
      title: '6-month-old kitten',
      inputs: { years: 0, months: 6 },
      outputs: { humanAge: 10, stage: 'Kitten', next: 'Young adult at 1 year' },
    },
    {
      title: '18-month-old cat',
      inputs: { years: 1, months: 6 },
      outputs: { humanAge: 21, stage: 'Young adult' },
    },
    {
      title: '15-year-old cat',
      inputs: { years: 15 },
      outputs: {
        humanAge: 76,
        stage: 'Senior',
        next: null,
        checkups: 'At least every 6 months',
      },
    },
  ],
});
