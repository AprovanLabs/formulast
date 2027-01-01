import { check, defineFormula, f } from 'formulast';
import { clock, readElapsed, spelled } from '../_shared/elapsed';

// meters per distance unit, distance label, speed label
const UNITS = {
  km: [1000, 'km', 'km/h'],
  mi: [1609.344, 'mi', 'mph'],
  m: [1, 'm', 'm/s'],
  ft: [0.3048, 'ft', 'ft/s'],
  nmi: [1852, 'nmi', 'kn'],
} as const;
type U = keyof typeof UNITS;
const per = (i: 1 | 2) => ({
  units: Object.fromEntries(
    (Object.keys(UNITS) as U[]).filter((k) => k !== 'km').map((k) => [k, { unit: UNITS[k][i] }]),
  ),
});
const dist = { unit: 'km', follows: per(1) };
const spd = { unit: 'km/h', follows: per(2) };
const secsPer = (u: U) => (u === 'm' || u === 'ft' ? 1 : 3600);

export default defineFormula({
  title: 'Speed, distance, and time',
  summary: 'Finds speed, distance, or travel time when you know the other two.',
  about:
    'Fill in any two of distance, time, and speed, and leave the third blank. The answer assumes a steady average speed, so allow extra time for stops, traffic, and slower stretches. Write time as hours and minutes (2:30), as hours, minutes, and seconds (0:01:15), or with units (90 min, 12 s). A bare number counts as minutes.',
  tags: [
    'speed distance time',
    'average speed',
    'travel time',
    'how long will it take',
    'how fast was i going',
    'how far can i go',
    'velocity',
    'eta',
    'driving time',
    'pace',
  ],
  equation: 'speed = distance ÷ time\ndistance = speed × time\ntime = distance ÷ speed',
  solve: { inputs: ['distance', 'time', 'speed'], count: 2 },
  headline: 'solved',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'km',
      options: {
        km: 'Kilometers, km/h',
        mi: 'Miles, mph',
        m: 'Meters, m/s',
        ft: 'Feet, ft/s',
        nmi: 'Nautical miles, knots',
      },
    }),
    distance: f.optional(f.number({ label: 'Distance', ...dist, min: 0.0001, max: 1e9 })),
    time: f.optional(
      f.text({
        label: 'Time',
        maxLength: 40,
        help: 'h:mm, h:mm:ss, or with units such as 45 min. A bare number is minutes.',
      }),
    ),
    speed: f.optional(f.number({ label: 'Average speed', ...spd, min: 0.0001, max: 1e9 })),
  },
  outputs: {
    solved: f.text({ label: 'Solved for', help: 'The name of the output worked out.' }),
    duration: f.text({ label: 'Time' }),
    outSpeed: f.number({ label: 'Average speed', ...spd }),
    outDistance: f.number({ label: 'Distance', ...dist }),
    hours: f.number({ label: 'Time in hours', unit: 'h' }),
    seconds: f.number({ label: 'Time in seconds', unit: 's' }),
    kmh: f.number({ label: 'Speed in km/h', unit: 'km/h' }),
    mph: f.number({ label: 'Speed in mph', unit: 'mph' }),
    ms: f.number({ label: 'Speed in m/s', unit: 'm/s' }),
    pace: f.optional(
      f.text({ label: 'Pace per km', follows: { units: { mi: { label: 'Pace per mile' } } } }),
    ),
  },
  compute: ({ units, distance, time, speed }) => {
    const t = time?.trim() ? readElapsed(time, 'time') : null;
    const given = [distance, t, speed].filter((v) => v !== null).length;
    check(given >= 2, 'Fill in two of distance, time, and speed.');
    check(given === 2, 'Clear one of distance, time, or speed so it can be worked out.');
    check(t === null || t > 0, 'Enter a time longer than zero.', 'time');
    const k = secsPer(units);
    const d = distance ?? (speed! * t!) / k;
    const secs = t ?? (d / speed!) * k;
    const v = speed ?? (d / secs) * k;
    check(
      secs <= 1e12 && d <= 1e15 && v <= 1e15,
      'That combination gives an answer too large to show.',
    );
    const ms = (v * UNITS[units][0]) / k;
    const paceSecs = (units === 'mi' ? 1609.344 : 1000) / ms;
    return {
      solved: t === null ? 'duration' : speed === null ? 'outSpeed' : 'outDistance',
      duration: secs < 10 ? `${Number(secs.toPrecision(4))} s` : spelled(secs),
      outSpeed: v,
      outDistance: d,
      hours: secs / 3600,
      seconds: secs,
      kmh: ms * 3.6,
      mph: (ms * 3600) / 1609.344,
      ms,
      pace:
        (units === 'km' || units === 'mi') && paceSecs >= 1 && paceSecs < 360000
          ? clock(paceSecs)
          : null,
    };
  },
  examples: [
    {
      title: 'Time for a 250 km drive',
      inputs: { distance: 250, speed: 80 },
      outputs: { solved: 'duration', duration: '3 h 7 min 30 s', hours: 3.125, kmh: 80 },
    },
    {
      title: 'Average speed in mph',
      inputs: { units: 'mi', distance: 150, time: '2:30' },
      outputs: { solved: 'outSpeed', outSpeed: 60, kmh: 96.56064, ms: 26.8224, pace: '1:00' },
    },
    {
      title: 'Distance covered in 45 minutes',
      inputs: { time: '45 min', speed: 12 },
      outputs: { solved: 'outDistance', outDistance: 9, pace: '5:00' },
    },
    {
      title: 'A 100 m sprint',
      inputs: { units: 'm', distance: 100, time: '12.5 s' },
      outputs: { outSpeed: 8, kmh: 28.8 },
    },
    {
      title: 'Crossing 64 feet',
      inputs: { units: 'ft', distance: 64, speed: 32 },
      outputs: { seconds: 2, duration: '2 s', mph: 21.81818 },
      tolerance: 0.0001,
    },
    {
      title: 'A passage by boat',
      inputs: { units: 'nmi', distance: 42, speed: 6 },
      outputs: { hours: 7, kmh: 11.112 },
    },
  ],
  refusals: [
    { inputs: { distance: 10 }, message: 'Fill in two' },
    { inputs: { distance: 10, time: '1:00', speed: 10 }, message: 'Clear one' },
  ],
});
