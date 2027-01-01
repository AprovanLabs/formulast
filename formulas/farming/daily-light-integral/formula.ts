import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Daily light integral',
  summary: 'Relates light intensity, hours of light, and the total light plants receive in a day.',
  about:
    'Fill in any two of intensity, hours, and daily light integral to get the third. Intensity is PPFD, the photosynthetic photons landing on a square meter each second, averaged over the lit hours. For a 24-hour average from a weather or greenhouse logger, enter 24 hours. The light class follows the bands growers use for greenhouse flowers. Outdoors the daily total ranges from about 5 to 60 mol/m², and inside a greenhouse it seldom passes 25. Plants that flower by day length may not tolerate long hours even when the total is right.',
  tags: [
    'dli',
    'daily light integral',
    'ppfd',
    'grow light',
    'photoperiod',
    'greenhouse',
    'how long to run grow lights',
  ],
  equation: 'DLI (mol/m²/day) = PPFD × hours × 3600 ÷ 1,000,000',
  sources: [
    {
      title: 'Purdue Extension HO-238-W: Measuring Daily Light Integral in a Greenhouse',
      url: 'https://www.extension.purdue.edu/extmedia/HO/HO-238-W.pdf',
    },
  ],
  inputs: {
    ppfd: f.optional(
      f.number({ label: 'Light intensity (PPFD)', unit: 'µmol/m²/s', min: 1, max: 5000 }),
    ),
    hours: f.optional(f.number({ label: 'Hours of light', unit: 'h', min: 0.1, max: 24 })),
    dli: f.optional(
      f.number({ label: 'Daily light integral', unit: 'mol/m²/day', min: 0.01, max: 200 }),
    ),
  },
  solve: { inputs: ['ppfd', 'hours', 'dli'], count: 2 },
  headline: 'solved',
  outputs: {
    solved: f.text({ label: 'Solved for' }),
    dliOut: f.number({ label: 'Daily light integral', unit: 'mol/m²/day', decimals: 2 }),
    ppfdOut: f.number({ label: 'Light intensity (PPFD)', unit: 'µmol/m²/s', decimals: 0 }),
    hoursOut: f.number({ label: 'Hours of light', unit: 'h', decimals: 1 }),
    level: f.text({ label: 'Light class for greenhouse crops' }),
  },
  compute: ({ ppfd, hours, dli }) => {
    check(
      [ppfd, hours, dli].filter((v) => v !== null).length === 2,
      'Enter exactly two of intensity, hours, and daily light.',
    );
    const k = 0.0036;
    const ppfdOut = ppfd ?? dli! / (hours! * k);
    const hoursOut = hours ?? dli! / (ppfdOut * k);
    const dliOut = dli ?? ppfdOut * hoursOut * k;
    check(
      hoursOut <= 24 + 1e-9,
      'That target needs more than 24 hours. Raise the intensity.',
      'dli',
    );
    const level =
      dliOut < 3
        ? 'Below low light'
        : dliOut < 6
          ? 'Low light'
          : dliOut < 12
            ? 'Medium light'
            : dliOut <= 18
              ? 'High light'
              : 'Very high light';
    return {
      solved: dli === null ? 'dliOut' : ppfd === null ? 'ppfdOut' : 'hoursOut',
      dliOut,
      ppfdOut,
      hoursOut,
      level,
    };
  },
  examples: [
    {
      title: 'Grow light for 16 hours',
      inputs: { ppfd: 250, hours: 16 },
      outputs: { dliOut: 14.4, level: 'High light' },
    },
    {
      title: 'Hours needed for 12 mol',
      inputs: { ppfd: 200, dli: 12 },
      outputs: { solved: 'hoursOut', hoursOut: 16.666667 },
    },
    {
      title: 'Intensity needed for 17 mol',
      inputs: { hours: 16, dli: 17 },
      outputs: { solved: 'ppfdOut', ppfdOut: 295.13889 },
    },
    {
      title: 'Winter sunlight averaged over 24 hours',
      inputs: { ppfd: 36.8, hours: 24 },
      outputs: { dliOut: 3.17952, level: 'Low light' },
    },
  ],
  refusals: [{ inputs: { ppfd: 50, dli: 20 }, message: 'more than 24 hours' }],
});
