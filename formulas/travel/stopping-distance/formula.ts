import { check, defineFormula, f } from 'formulast';

const G = 9.80665;
const GRIP = { dry: 0.7, wet: 0.4, snow: 0.2, ice: 0.1, design: (11.2 * 0.3048) / G };

export default defineFormula({
  title: 'How far does a car take to stop?',
  summary: 'Estimates total stopping distance from speed, reaction time, road grip, and slope.',
  about:
    'Stopping distance is the ground covered while the driver reacts plus the ground covered while braking. Braking distance grows with the square of speed, so doubling speed quadruples it. Grip values for each surface are rough midpoints for a passenger car with good tires. The road design option uses the AASHTO deceleration of 3.4 m/s² (11.2 ft/s²), which is normally paired with a 2.5 s reaction time.',
  tags: [
    'stopping distance',
    'braking distance',
    'reaction time',
    'thinking distance',
    'road safety',
    'following distance',
    'driving',
  ],
  equation:
    'reaction distance = v × t\nbraking distance = v² ÷ (2 g (μ + grade))\ntotal = reaction distance + braking distance',
  sources: [
    {
      title:
        'AASHTO, A Policy on Geometric Design of Highways and Streets, stopping sight distance',
    },
  ],
  caution:
    'A rough estimate. Worn tires, poor brakes, heavy loads, and real road conditions can lengthen stopping distances considerably.',
  inputs: {
    speed: f.number({ label: 'Speed', min: 0, max: 400 }),
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'km/h and meters', us: 'mph and feet' },
    }),
    surface: f.choice({
      label: 'Road surface',
      default: 'dry',
      options: {
        dry: 'Dry asphalt (μ 0.7)',
        wet: 'Wet asphalt (μ 0.4)',
        snow: 'Packed snow (μ 0.2)',
        ice: 'Ice (μ 0.1)',
        design: 'AASHTO road design (3.4 m/s²)',
      },
    }),
    reaction: f.number({
      label: 'Reaction time',
      unit: 's',
      min: 0,
      max: 10,
      step: 0.1,
      default: 1.5,
    }),
    grade: f.percent({
      label: 'Road grade',
      min: -30,
      max: 30,
      default: 0,
      advanced: true,
      help: 'Positive uphill, negative downhill.',
    }),
    grip: f.optional(
      f.number({
        label: 'Custom friction coefficient',
        min: 0.05,
        max: 1.5,
        step: 0.05,
        advanced: true,
        help: 'Overrides the road surface.',
      }),
    ),
  },
  outputs: {
    total: f.number({
      label: 'Total stopping distance',
      decimals: 1,
      help: 'In meters, or feet with US units.',
    }),
    reactionDistance: f.number({ label: 'Reaction distance', decimals: 1 }),
    brakingDistance: f.number({ label: 'Braking distance', decimals: 1 }),
    distanceUnit: f.text({ label: 'Distances measured in' }),
    time: f.number({ label: 'Time to stop', unit: 's', decimals: 1 }),
    deceleration: f.number({ label: 'Deceleration', unit: 'm/s²', decimals: 2 }),
    bySpeed: f.table({
      label: 'Distance by speed',
      columns: {
        speed: f.number({ label: 'Speed' }),
        reaction: f.number({ label: 'Reaction', decimals: 1 }),
        braking: f.number({ label: 'Braking', decimals: 1 }),
      },
    }),
  },
  compute: ({ speed, units, surface, reaction, grade, grip }) => {
    const us = units === 'us';
    const toMs = us ? 0.44704 : 1 / 3.6;
    const perM = us ? 1 / 0.3048 : 1;
    const net = (grip ?? GRIP[surface]) + grade / 100;
    check(
      net >= 0.02,
      'With this little grip on such a steep descent the car can barely slow down. Lower the slope or raise the grip.',
      'grade',
    );
    const deceleration = G * net;
    const at = (s: number) => {
      const v = s * toMs;
      return {
        speed: s,
        reaction: v * reaction * perM,
        braking: ((v * v) / (2 * deceleration)) * perM,
      };
    };
    const now = at(speed);
    const speeds = us ? [20, 30, 40, 50, 60, 70, 80] : [30, 50, 70, 90, 110, 130];
    return {
      total: now.reaction + now.braking,
      reactionDistance: now.reaction,
      brakingDistance: now.braking,
      distanceUnit: us ? 'ft' : 'm',
      time: reaction + (speed * toMs) / deceleration,
      deceleration,
      bySpeed: speeds.map(at),
    };
  },
  examples: [
    {
      title: 'Highway on dry asphalt',
      inputs: { speed: 100 },
      outputs: { reactionDistance: 41.6667, brakingDistance: 56.2013, total: 97.868 },
      tolerance: 0.001,
    },
    {
      title: 'AASHTO design at 60 mph',
      inputs: { speed: 60, units: 'us', surface: 'design', reaction: 2.5 },
      outputs: { total: 566.04, distanceUnit: 'ft' },
      tolerance: 1.5,
    },
    {
      title: 'Wet downhill in town',
      inputs: { speed: 50, surface: 'wet', reaction: 1, grade: -5 },
      outputs: { total: 41.9895 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { speed: 50, surface: 'ice', grade: -10 }, message: 'barely slow down' }],
});
