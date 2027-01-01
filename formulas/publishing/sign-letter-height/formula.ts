import { check, defineFormula, f } from 'formulast';

const FT = 0.3048;
const ROAD = {
  simple: { detect: 0.5, again: 0.02, turn: 4, before: 8, after: 4 },
  complex: { detect: 1, again: 0.04, turn: 5, before: 10, after: 5 },
  multi: { detect: 1, again: 0.04, turn: 6, before: 11, after: 5 },
};
const CROWD = { open: 1, moderate: 0.83, high: 0.67 };

const metric = (unit: string, max?: number, min?: number) => ({
  units: { metric: { unit, ...(max === undefined ? {} : { max, min }) } },
});

export default defineFormula({
  title: 'Sign letter height',
  summary: 'Finds the letter height a sign needs to be read from a distance or by passing drivers.',
  about:
    'Follows the United States Sign Council method. The legibility index is the feet of viewing distance each inch of capital letter height provides. It averages 30 and ranges from about 20 to 38 with typeface, color, and lighting; all capitals need about 15% more height. Busy surroundings cut the index. For drivers, the viewing distance is how far they travel while noticing the sign, reading it, and, if they must turn in before reaching it, maneuvering. Sign area treats each letter as a square and keeps 60% of the face empty. The result is a legibility threshold; for easy impact, sign makers often use 10 feet per inch.',
  tags: [
    'legibility index',
    'sign visibility',
    'viewing distance',
    'letter size',
    'how big should sign letters be',
    'wayfinding',
    'storefront sign',
    'banner text size',
  ],
  equation:
    'letter height (in) = distance (ft) ÷ adjusted index\nadjusted index = index × 1, 0.83, or 0.67\nreaction time = detection + letters × (0.1 s + reorientation) + maneuver\ndistance = speed × reaction time\nsign area = letters × height² ÷ 0.4',
  sources: [
    {
      title: 'USSC Foundation: Guideline standards for on-premise signs (2018)',
      url: 'https://usscfoundation.org/wp-content/uploads/2018/03/USSC-Guideline-Standards-for-On-Premise-Signs-2018.pdf',
    },
  ],
  caution:
    'A planning guide for on-premise signs. Local sign codes, accessibility rules, and traffic sign standards may set their own sizes.',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'imperial',
      options: { imperial: 'Feet, inches, mph', metric: 'Meters, cm, km/h' },
    }),
    from: f.choice({
      label: 'Start from',
      default: 'distance',
      options: {
        distance: 'Viewing distance',
        speed: 'Driving speed',
        height: 'Letter height',
      },
    }),
    distance: f.optional(
      f.number({
        label: 'Viewing distance',
        unit: 'ft',
        min: 1,
        max: 10000,
        follows: metric('m', 3000, 0.3),
        when: { from: 'distance' },
      }),
    ),
    speed: f.optional(
      f.number({
        label: 'Traffic speed',
        unit: 'mph',
        min: 5,
        max: 100,
        follows: metric('km/h', 160, 8),
        when: { from: 'speed' },
      }),
    ),
    height: f.optional(
      f.number({
        label: 'Capital letter height',
        unit: 'in',
        min: 0.1,
        max: 500,
        follows: metric('cm', 1300, 0.25),
        when: { from: 'height' },
      }),
    ),
    road: f.choice({
      label: 'Road',
      default: 'complex',
      when: { from: 'speed' },
      options: {
        simple: 'Simple, light traffic',
        complex: 'Built-up commercial area',
        multi: 'Multi-lane, over 35 mph',
      },
    }),
    maneuver: f.choice({
      label: 'Driver turns in',
      default: 'before',
      when: { from: 'speed' },
      options: { before: 'Before the sign', after: 'After the sign, or not at all' },
    }),
    letters: f.optional(
      f.integer({
        label: 'Letters in the message',
        min: 1,
        max: 200,
        help: 'Adds sign area and a message-specific reading time. Without it, driving assumes 30 letters.',
      }),
    ),
    crowd: f.choice({
      label: 'Surroundings',
      default: 'open',
      options: { open: 'Open or on foot', moderate: 'Moderately busy', high: 'Highly congested' },
    }),
    index: f.number({
      label: 'Legibility index',
      unit: 'ft per in',
      min: 5,
      max: 60,
      default: 30,
      advanced: true,
      help: 'Feet of distance per inch of height. 30 is average; 10 is the rule of thumb for impact.',
    }),
    caps: f.boolean({
      label: 'All capital letters',
      default: false,
      advanced: true,
      help: 'Adds 15% to the height. Leave off if your index already allows for capitals.',
    }),
  },
  headline: { from: { height: 'reach' } },
  outputs: {
    letterHeight: f.number({
      label: 'Capital letter height',
      unit: 'in',
      decimals: 1,
      follows: metric('cm'),
    }),
    reach: f.number({ label: 'Viewing distance', unit: 'ft', decimals: 0, follows: metric('m') }),
    time: f.optional(f.number({ label: 'Viewer reaction time', unit: 's', decimals: 1 })),
    adjusted: f.number({ label: 'Adjusted legibility index', unit: 'ft per in', decimals: 1 }),
    impact: f.number({
      label: 'Distance for easy impact',
      unit: 'ft',
      decimals: 0,
      follows: metric('m'),
      help: 'At 10 feet per inch of letter height.',
    }),
    area: f.optional(
      f.number({ label: 'Minimum sign area', unit: 'ft²', decimals: 1, follows: metric('m²') }),
    ),
  },
  compute: (i) => {
    const m = i.units === 'metric';
    const li = (i.index * CROWD[i.crowd]) / (i.caps ? 1.15 : 1);
    let ft: number;
    let time: number | null = null;
    if (i.from === 'distance') {
      check(i.distance !== null, 'Enter the viewing distance.', 'distance');
      ft = m ? i.distance / FT : i.distance;
    } else if (i.from === 'speed') {
      check(i.speed !== null, 'Enter the traffic speed.', 'speed');
      const r = ROAD[i.road];
      const before = i.maneuver === 'before';
      time =
        i.letters === null
          ? before
            ? r.before
            : r.after
          : r.detect + i.letters * (0.1 + r.again) + (before ? r.turn : 0);
      const fps = m ? i.speed / 3.6 / FT : (i.speed * 5280) / 3600;
      ft = fps * time;
    } else {
      check(i.height !== null, 'Enter the letter height.', 'height');
      ft = (m ? i.height / 2.54 : i.height) * li;
    }
    const inches = ft / li;
    const dist = (v: number) => (m ? v * FT : v);
    const sqft = i.letters === null ? null : (i.letters * inches * inches) / 144 / 0.4;
    return {
      letterHeight: m ? inches * 2.54 : inches,
      reach: dist(ft),
      time,
      adjusted: li,
      impact: dist(inches * 10),
      area: sqft === null ? null : m ? sqft * FT * FT : sqft,
    };
  },
  examples: [
    {
      title: 'Storefront seen from 300 ft',
      inputs: { distance: 300, letters: 12 },
      outputs: { letterHeight: 10, reach: 300, impact: 100, area: 20.833333 },
    },
    {
      // Inputs of the guideline's worked example, which rounds to 9 s, 530 ft, and 17 in.
      title: 'Bank sign on a 40 mph road',
      inputs: { from: 'speed', speed: 40, letters: 23, index: 31 },
      outputs: { time: 9.22, reach: 540.906667, letterHeight: 17.448602, area: 121.570061 },
    },
    {
      title: 'Multi-lane road, busy surroundings',
      inputs: { from: 'speed', speed: 45, road: 'multi', crowd: 'moderate' },
      outputs: { time: 11, reach: 726, adjusted: 24.9, letterHeight: 29.156627 },
    },
    {
      title: 'Reach of 6 in capitals',
      inputs: { from: 'height', height: 6, caps: true, crowd: 'high' },
      outputs: { reach: 104.869565, impact: 60 },
    },
    {
      title: 'Metric wayfinding sign',
      inputs: {
        units: 'metric',
        from: 'speed',
        speed: 36,
        road: 'simple',
        maneuver: 'after',
        letters: 10,
      },
      // 0.5 + 1.2 = 1.7 s at 10 m/s
      outputs: { time: 1.7, reach: 17, letterHeight: 4.722222, area: 0.0557485 },
    },
  ],
  refusals: [{ inputs: { from: 'speed' }, message: 'traffic speed' }],
});
