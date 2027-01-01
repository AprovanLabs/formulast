import { check, defineFormula, degrees, f, radians } from 'formulast';
import {
  bearingIn,
  clean,
  compass,
  duration,
  FORMULARY,
  holdCourse,
  need,
  PLANNING,
  turn,
} from '../_shared/flight';

const dir = (label: string, find: string, help?: string) =>
  f.optional(f.number({ label, unit: '°', min: 0, max: 360, help, when: { find } }));

export default defineFormula({
  title: 'Wind triangle',
  summary:
    'Finds the heading and ground speed for a course in wind, or works out the wind from a flown track.',
  about:
    'The classic E6B problem. To hold a course you point the nose into the wind by the wind correction angle, and the wind left over adds to or takes from your ground speed. In flight, the reverse gives the actual wind from your heading, track, and ground speed. Keep every direction on the same reference, all true or all magnetic. Winds aloft forecasts are true.',
  tags: [
    'wind correction angle',
    'ground speed',
    'heading',
    'e6b',
    'crab angle',
    'drift',
    'navigation',
    'what heading should i fly',
  ],
  equation:
    'WCA = asin(wind × sin(wind direction − course) ÷ TAS)\nheading = course + WCA\nground speed = TAS × cos WCA − wind × cos(wind direction − course)',
  sources: [FORMULARY],
  caution: PLANNING,
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'heading',
      options: { heading: 'Heading and ground speed', wind: 'Wind from a flown track' },
    }),
    course: bearingIn('Course', 'The track over the ground.'),
    airspeed: f.number({ label: 'True airspeed', unit: 'kt', min: 10, max: 2000 }),
    windFrom: dir('Wind direction', 'heading', 'The direction the wind blows from.'),
    windSpeed: f.optional(
      f.number({ label: 'Wind speed', unit: 'kt', min: 0, max: 300, when: { find: 'heading' } }),
    ),
    flownHeading: dir('Heading flown', 'wind'),
    flownSpeed: f.optional(
      f.number({
        label: 'Ground speed observed',
        unit: 'kt',
        min: 1,
        max: 2500,
        when: { find: 'wind' },
      }),
    ),
    distance: f.optional(f.number({ label: 'Leg distance', unit: 'nmi', min: 0.1, max: 20000 })),
  },
  outputs: {
    heading: f.optional(f.number({ label: 'Heading', unit: '°', decimals: 0 })),
    windDirection: f.optional(f.number({ label: 'Wind direction', unit: '°', decimals: 0 })),
    windFound: f.optional(f.number({ label: 'Wind speed', unit: 'kt', decimals: 1 })),
    groundSpeed: f.optional(f.number({ label: 'Ground speed', unit: 'kt', decimals: 1 })),
    correction: f.number({
      label: 'Wind correction angle',
      unit: '°',
      decimals: 1,
      help: 'Positive means the nose points right of the course.',
    }),
    headwind: f.number({
      label: 'Headwind component',
      unit: 'kt',
      decimals: 1,
      help: 'Airspeed minus ground speed. Negative is a tailwind.',
    }),
    legTime: f.optional(f.text({ label: 'Time for the leg' })),
  },
  headline: { find: { wind: 'windFound' } },
  compute: (i) => {
    const { course, airspeed, distance } = i;
    const time = (gs: number) => (distance === null ? null : duration((distance / gs) * 60));
    if (i.find === 'heading') {
      const from = need(i.windFrom, 'windFrom', 'the wind direction');
      const wind = need(i.windSpeed, 'windSpeed', 'the wind speed');
      const r = holdCourse(course, airspeed, from, wind);
      return {
        heading: r.heading,
        windDirection: null,
        windFound: null,
        groundSpeed: r.ground,
        correction: r.offset,
        headwind: clean(airspeed - r.ground),
        legTime: time(r.ground),
      };
    }
    const hd = need(i.flownHeading, 'flownHeading', 'the heading flown');
    const gs = need(i.flownSpeed, 'flownSpeed', 'the ground speed');
    const [h, c] = [radians(hd), radians(course)];
    // The wind blows from wherever the air vector exceeds the ground vector.
    const east = airspeed * Math.sin(h) - gs * Math.sin(c);
    const north = airspeed * Math.cos(h) - gs * Math.cos(c);
    const wind = clean(Math.hypot(east, north));
    check(wind <= 400, 'These values imply a wind over 400 kt. Check the heading and speeds.');
    return {
      heading: null,
      windDirection: wind === 0 ? null : compass(degrees(Math.atan2(east, north))),
      windFound: wind,
      groundSpeed: null,
      correction: turn(hd - course),
      headwind: clean(airspeed - gs),
      legTime: time(gs),
    };
  },
  examples: [
    {
      title: 'Cross-country leg',
      inputs: { course: 90, airspeed: 120, windFrom: 40, windSpeed: 20, distance: 150 },
      outputs: { heading: 82.66479347, groundSpeed: 106.1621892, correction: -7.335206532 },
    },
    {
      title: 'Direct crosswind from the left',
      inputs: { course: 10, airspeed: 100, windFrom: 280, windSpeed: 50, distance: 86.60254 },
      outputs: { heading: 340, correction: -30, groundSpeed: 86.60254, legTime: '1 h 00 min' },
    },
    {
      title: 'Wind found in flight',
      inputs: { find: 'wind', course: 0, airspeed: 100, flownHeading: 30, flownSpeed: 86.60254 },
      outputs: { windDirection: 90, windFound: 50, correction: 30 },
      tolerance: 0.001,
    },
    {
      title: 'Calm air',
      inputs: { find: 'wind', course: 200, airspeed: 110, flownHeading: 200, flownSpeed: 110 },
      outputs: { windDirection: null, windFound: 0 },
    },
  ],
  refusals: [
    { inputs: { course: 0, airspeed: 40, windFrom: 90, windSpeed: 60 }, message: 'crosswind' },
    { inputs: { course: 0, airspeed: 40, windFrom: 0, windSpeed: 60 }, message: 'headwind' },
  ],
});
