import { check, defineFormula, f, solve } from 'formulast';

const brix = (sg: number) => 182.46007 * sg ** 3 - 775.68212 * sg ** 2 + 1262.7794 * sg - 669.56218;
const gravity = (b: number) => Math.max(1, solve((sg) => brix(sg) - b, 0.99, 1.3) ?? 1);

const MODELS = {
  linear: (i: number, r: number) => 1 - 0.00085683 * i + 0.0034941 * r,
  cubic: (i: number, r: number) =>
    1 -
    0.0044993 * i +
    0.011774 * r +
    0.00027581 * i ** 2 -
    0.0012717 * r ** 2 -
    0.00000728 * i ** 3 +
    0.000063293 * r ** 3,
};

export default defineFormula({
  title: 'Refractometer correction',
  summary: 'Converts Brix readings to specific gravity and corrects them for alcohol in beer.',
  about:
    'A refractometer is calibrated for sucrose, so wort reads a little high. Dividing by a wort correction factor, typically 1.04, fixes that; use 1 for sugar solutions and juice. Once fermentation starts, alcohol bends light too and the raw reading is far above the true gravity. Sean Terrill’s correlations estimate final gravity from the readings before and after fermentation. They were fitted to beers with original gravity of 1.036–1.106 and 73–91% apparent attenuation, and Terrill found the linear one slightly more accurate. They are not meant for wine or for readings early in fermentation.',
  tags: [
    'refractometer',
    'brix',
    'brix to sg',
    'specific gravity',
    'plato',
    'wort correction factor',
    'homebrew',
    'beer',
    'final gravity',
    'brix to specific gravity',
  ],
  equation:
    'corrected Brix = reading ÷ wort correction factor\n°Bx = 182.46007 SG³ − 775.68212 SG² + 1262.7794 SG − 669.56218\nlinear FG = 1 − 0.00085683 × O + 0.0034941 × F\ncubic FG = 1 − 0.0044993 O + 0.011774 F + 0.00027581 O² − 0.0012717 F² − 0.00000728 O³ + 0.000063293 F³\nABV % = (OG − FG) × 131.25',
  sources: [
    {
      title: 'Sean Terrill (2011), Refractometer FG Results (archived)',
      url: 'https://web.archive.org/web/20240115205512/http://seanterrill.com/2011/04/07/refractometer-fg-results/',
    },
    {
      title:
        'NBS Circular C440, Polarimetry, Saccharimetry and the Sugars; polynomial via Wikipedia, Brix',
      url: 'https://en.wikipedia.org/wiki/Brix',
    },
  ],
  inputs: {
    stage: f.choice({
      label: 'Sample',
      default: 'fermented',
      options: { fermented: 'Fermented beer', unfermented: 'Before fermentation' },
    }),
    original: f.number({
      label: 'Original reading',
      unit: '°Bx',
      min: 0,
      max: 40,
      step: 0.1,
      follows: { stage: { unfermented: { label: 'Reading' } } },
      help: 'The Brix value shown on the refractometer.',
    }),
    final: f.optional(
      f.number({
        label: 'Final reading',
        unit: '°Bx',
        min: 1,
        max: 30,
        step: 0.1,
        when: { stage: 'fermented' },
      }),
    ),
    factor: f.number({
      label: 'Wort correction factor',
      min: 0.9,
      max: 1.2,
      step: 0.01,
      default: 1.04,
    }),
    model: f.choice({
      label: 'Correction model',
      default: 'linear',
      options: { linear: 'Terrill linear', cubic: 'Terrill cubic' },
      when: { stage: 'fermented' },
      advanced: true,
    }),
  },
  outputs: {
    fg: f.optional(f.number({ label: 'Corrected final gravity', decimals: 3 })),
    og: f.number({
      label: 'Original gravity',
      decimals: 3,
      follows: { stage: { unfermented: { label: 'Specific gravity' } } },
    }),
    corrected: f.number({
      label: 'Corrected original reading',
      unit: '°P',
      decimals: 1,
      follows: { stage: { unfermented: { label: 'Corrected reading' } } },
    }),
    abv: f.optional(f.percent({ label: 'Alcohol by volume', decimals: 1 })),
    attenuation: f.optional(f.percent({ label: 'Apparent attenuation', decimals: 0 })),
    fit: f.optional(f.text({ label: 'Reliability' })),
  },
  compute: ({ stage, original, final, factor, model }) => {
    const o = original / factor;
    const og = gravity(o);
    if (stage === 'unfermented')
      return { fg: null, og, corrected: o, abv: null, attenuation: null, fit: null };
    check(
      o >= 6 && o <= 30,
      'Alcohol correction covers original readings of 6–30 °Bx after wort correction.',
      'original',
    );
    check(final !== null, 'Enter the final reading.', 'final');
    check(final < original, 'The final reading should be below the original.', 'final');
    const fg = MODELS[model](o, final / factor);
    const attenuation = ((og - fg) / (og - 1)) * 100;
    check(
      attenuation >= 50 && attenuation <= 110 && fg >= 0.99,
      'These readings are too far outside the range the correction was built for. Use a hydrometer.',
      'final',
    );
    const inside = og >= 1.036 && og <= 1.106 && attenuation >= 73 && attenuation <= 91;
    return {
      fg,
      og,
      corrected: o,
      abv: (og - fg) * 131.25,
      attenuation,
      fit: inside
        ? 'Within the range the model was fitted to'
        : 'Outside the fitted range; confirm with a hydrometer',
    };
  },
  examples: [
    {
      title: 'Finished pale ale',
      inputs: { original: 13, final: 7 },
      outputs: { og: 1.05048, fg: 1.01281, abv: 4.944, attenuation: 74.6265, corrected: 12.5 },
      tolerance: 0.0005,
    },
    {
      title: 'Same beer, cubic model',
      inputs: { original: 13, final: 7, model: 'cubic' },
      outputs: { fg: 1.01357, abv: 4.8438 },
      tolerance: 0.0001,
    },
    {
      title: 'Published stout readings',
      inputs: { original: 24.8, final: 14.6 },
      outputs: { fg: 1.0286 },
      tolerance: 0.00005,
    },
    {
      title: 'Wort before fermentation',
      inputs: { stage: 'unfermented', original: 20 },
      outputs: { og: 1.07956, corrected: 19.2308, fg: null },
      tolerance: 0.0001,
    },
    {
      title: 'Pure sugar solution',
      inputs: { stage: 'unfermented', original: 9.99325, factor: 1 },
      outputs: { og: 1.04 },
      tolerance: 0.00001,
    },
  ],
  refusals: [{ inputs: { original: 13, final: 12.5 }, message: 'hydrometer' }],
});
