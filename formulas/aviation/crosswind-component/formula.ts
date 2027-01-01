import { check, defineFormula, f, radians } from 'formulast';
import { bearingIn, clean, compass, FORMULARY, PLANNING, side, turn } from '../_shared/flight';

export default defineFormula({
  title: 'Crosswind component',
  summary: 'Splits the wind into the parts blowing across and along a runway.',
  about:
    'Compare the crosswind with your aircraft’s demonstrated crosswind and your own limit before choosing a runway. Use the same reference for both directions: tower and ATIS winds are magnetic like runway numbers, while METAR and TAF winds are true. A runway number gives its heading only to the nearest 10°, so enter the charted heading when you have it. With gusts, the gust crosswind is the figure to respect.',
  tags: [
    'crosswind',
    'headwind',
    'tailwind',
    'runway',
    'e6b',
    'wind component',
    'landing',
    'aviation',
    'what is the crosswind',
  ],
  equation:
    'θ = wind direction − runway heading\nheadwind = wind × cos θ (negative is a tailwind)\ncrosswind = wind × sin θ',
  sources: [FORMULARY],
  caution: PLANNING,
  inputs: {
    runway: bearingIn('Runway heading', 'Runway 27 is about 270°.'),
    windFrom: bearingIn('Wind direction', 'The direction the wind blows from.'),
    windSpeed: f.number({ label: 'Wind speed', unit: 'kt', min: 0, max: 200 }),
    gust: f.optional(f.number({ label: 'Gust speed', unit: 'kt', min: 0, max: 250 })),
  },
  outputs: {
    crosswind: f.number({ label: 'Crosswind', unit: 'kt', decimals: 1 }),
    from: f.text({ label: 'Crosswind comes from' }),
    headwind: f.optional(f.number({ label: 'Headwind', unit: 'kt', decimals: 1 })),
    tailwind: f.optional(f.number({ label: 'Tailwind', unit: 'kt', decimals: 1 })),
    gustCrosswind: f.optional(f.number({ label: 'Crosswind in gusts', unit: 'kt', decimals: 1 })),
    gustAlong: f.optional(
      f.number({
        label: 'Headwind in gusts',
        unit: 'kt',
        decimals: 1,
        help: 'Negative is a tailwind.',
      }),
    ),
    angle: f.number({ label: 'Angle off the runway', unit: '°', decimals: 0 }),
    opposite: f.number({ label: 'Opposite runway heading', unit: '°', decimals: 0 }),
  },
  compute: ({ runway, windFrom, windSpeed, gust }) => {
    check(
      gust === null || gust >= windSpeed,
      'Gusts can’t be slower than the steady wind.',
      'gust',
    );
    const off = turn(windFrom - runway);
    const a = radians(off);
    const across = clean(Math.sin(a));
    const along = clean(Math.cos(a));
    const head = along * windSpeed;
    return {
      crosswind: Math.abs(across * windSpeed),
      from: windSpeed === 0 ? 'Neither' : side(across),
      headwind: head >= 0 ? head : null,
      tailwind: head < 0 ? -head : null,
      gustCrosswind: gust === null ? null : Math.abs(across * gust),
      gustAlong: gust === null ? null : clean(along * gust),
      angle: Math.abs(off),
      opposite: compass(runway + 180),
    };
  },
  examples: [
    {
      title: 'Formulary example: 060 at 20 on runway 3',
      inputs: { runway: 30, windFrom: 60, windSpeed: 20 },
      outputs: { crosswind: 10, headwind: 17.32, from: 'Right', angle: 30, opposite: 210 },
      tolerance: 0.005,
    },
    {
      title: 'Gusty wind from the left',
      inputs: { runway: 270, windFrom: 225, windSpeed: 12, gust: 20 },
      outputs: {
        crosswind: 8.485281,
        headwind: 8.485281,
        from: 'Left',
        gustCrosswind: 14.142136,
        gustAlong: 14.142136,
      },
    },
    {
      title: 'Quartering tailwind',
      inputs: { runway: 360, windFrom: 150, windSpeed: 10 },
      outputs: { crosswind: 5, tailwind: 8.660254, headwind: null, opposite: 180 },
    },
  ],
  refusals: [{ inputs: { runway: 90, windFrom: 90, windSpeed: 15, gust: 10 }, message: 'Gusts' }],
});
