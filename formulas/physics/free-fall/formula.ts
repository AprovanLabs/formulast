import { check, defineFormula, f, steps } from 'formulast';
import { exactly, gravity } from '../_shared/common';

export default defineFormula({
  title: 'Free fall',
  summary: 'Finds the fall time and landing speed from a height, or the height from a timed fall.',
  about:
    'Give either the height or the time the fall took, and leave the other blank. Only gravity acts, so the answer suits dense objects over short drops. Air resistance makes real falls slower, especially for light objects and long drops. A timed drop into a well also includes the moment sound takes to come back up, which this leaves out.',
  tags: [
    'free fall',
    'drop',
    'falling object',
    'gravity',
    'impact speed',
    'kinematics',
    'motion',
    'how long to fall',
  ],
  equation: 'h = v₀·t + ½·g·t²\nv = √(v₀² + 2·g·h)\nt = (v − v₀) ÷ g',
  headline: 'solved',
  solve: { inputs: ['height', 'time'], count: 1 },
  inputs: {
    height: f.optional(f.number({ label: 'Height', unit: 'm', min: 0.001, max: 1e6 })),
    time: f.optional(
      f.number({
        label: 'Fall time',
        unit: 's',
        min: 0.001,
        max: 1e4,
      }),
    ),
    startSpeed: f.number({
      label: 'Starting downward speed',
      unit: 'm/s',
      min: -1000,
      max: 1000,
      default: 0,
      advanced: true,
      help: 'Negative for an object thrown upward.',
    }),
    gravity: gravity(),
  },
  outputs: {
    fallTime: f.number({ label: 'Fall time', unit: 's' }),
    drop: f.number({ label: 'Height fallen', unit: 'm' }),
    impact: f.number({ label: 'Landing speed', unit: 'm/s' }),
    impactKmh: f.number({ label: 'Landing speed in km/h', unit: 'km/h', decimals: 1 }),
    solved: f.text({ label: 'Solved for' }),
    path: f.table({
      label: 'Fall over time',
      columns: {
        t: f.number({ label: 'Time', unit: 's' }),
        y: f.number({ label: 'Height above ground', unit: 'm' }),
        speed: f.number({ label: 'Downward speed', unit: 'm/s' }),
      },
    }),
  },
  chart: { type: 'line', table: 'path', x: 't', y: ['y'], title: 'Height above ground' },
  compute: ({ height, time, startSpeed: v0, gravity: g }) => {
    exactly(1, [height, time], 'Fill in either the height or the fall time.');
    let h: number;
    let t: number;
    if (height !== null) {
      h = height;
      const v = Math.sqrt(v0 * v0 + 2 * g * h);
      t = v0 > 0 ? (2 * h) / (v + v0) : (v - v0) / g;
    } else {
      t = time!;
      h = v0 * t + 0.5 * g * t * t;
      check(h > 0, 'After that time the object is still above where it started.', 'time');
    }
    const impact = Math.sqrt(v0 * v0 + 2 * g * h);
    return {
      fallTime: t,
      drop: h,
      impact,
      impactKmh: impact * 3.6,
      solved: height !== null ? 'fallTime' : 'drop',
      path: steps(0, t, 25).map((x) => ({
        t: x,
        y: Math.max(0, h - v0 * x - 0.5 * g * x * x),
        speed: v0 + g * x,
      })),
    };
  },
  examples: [
    {
      title: 'Dropped from 45 m',
      inputs: { height: 45 },
      outputs: { fallTime: 3.02943, impact: 29.7086 },
      tolerance: 0.0001,
    },
    {
      title: 'A three-second drop',
      inputs: { time: 3 },
      outputs: { drop: 44.1299, impact: 29.42 },
      tolerance: 0.0001,
    },
    {
      title: 'Tossed upward first',
      inputs: { height: 10, startSpeed: -5, gravity: 10 },
      outputs: { fallTime: 2, impact: 15 },
    },
  ],
  refusals: [{ inputs: { height: 10, time: 2 }, message: 'either' }],
});
