import { check, defineFormula, f } from 'formulast';

const us = (unit: string) => ({ units: { us: { unit } } });

export default defineFormula({
  title: 'Trip',
  summary: 'Solves for distance, speed, or time from the other two.',
  about: 'A fixture for tests. Its fields depend on one another and its headline moves.',
  tags: ['trip', 'speed'],
  inputs: {
    // Declared before the input it follows, to check that order doesn't matter.
    speed: f.optional(
      f.number({
        label: 'Speed',
        unit: 'km/h',
        min: 1,
        max: 300,
        follows: { units: { us: { unit: 'mph', max: 200 } } },
      }),
    ),
    units: f.choice({
      label: 'Units',
      options: { metric: 'Metric', us: 'Imperial' },
      default: 'metric',
    }),
    distance: f.optional(
      f.number({ label: 'Distance', unit: 'km', min: 1, max: 1000, follows: us('mi') }),
    ),
    hours: f.optional(f.number({ label: 'Time', unit: 'h', min: 0.1, max: 100 })),
    stops: f.boolean({ label: 'Stops', default: false }),
    rest: f.number({
      label: 'Rest',
      unit: 'min',
      min: 0,
      max: 60,
      default: 10,
      when: { stops: true },
      follows: { units: { us: { max: 120, default: 90 } } },
    }),
    legs: f.table({
      label: 'Legs',
      default: [],
      columns: {
        share: f.number({ label: 'Share', min: 0, max: 1, default: 0.5 }),
        name: f.optional(f.text({ label: 'Name' })),
      },
    }),
  },
  outputs: {
    solved: f.text({ label: 'Solved' }),
    outDistance: f.number({ label: 'Distance', unit: 'km', follows: us('mi') }),
    outSpeed: f.number({ label: 'Speed', unit: 'km/h', follows: us('mph') }),
    outHours: f.number({ label: 'Time', unit: 'h' }),
    restTotal: f.optional(f.number({ label: 'Rest', unit: 'min' })),
    path: f.table({
      label: 'Path',
      columns: {
        at: f.number({ label: 'At', unit: 'h' }),
        gone: f.number({ label: 'Gone', unit: 'km', follows: us('mi') }),
      },
    }),
  },
  headline: 'solved',
  solve: { inputs: ['speed', 'distance', 'hours'], count: 2 },
  chart: { type: 'line', table: 'path', x: 'at', y: ['gone'], scale: 'fit' },
  compute: ({ speed, distance, hours, stops, rest, legs }) => {
    check([speed, distance, hours].filter((v) => v !== null).length === 2, 'Give two values.');
    const d = distance ?? speed! * hours!;
    const s = speed ?? d / hours!;
    const h = hours ?? d / s;
    return {
      solved: distance === null ? 'outDistance' : speed === null ? 'outSpeed' : 'outHours',
      outDistance: d,
      outSpeed: s,
      outHours: h,
      restTotal: stops ? rest : null,
      path: legs.map((l) => ({ at: h * l.share, gone: d * l.share })),
    };
  },
  examples: [
    {
      title: 'Metric',
      inputs: { speed: 250, hours: 2, legs: [{ share: 1 }] },
      outputs: { solved: 'outDistance', outDistance: 500, restTotal: null },
    },
    {
      title: 'With stops',
      inputs: { units: 'us', distance: 100, hours: 2, stops: true, legs: [{ name: 'Half' }] },
      outputs: { solved: 'outSpeed', outSpeed: 50, restTotal: 90, path: [{ gone: 50 }] },
    },
  ],
  refusals: [{ inputs: { speed: 10 }, message: 'two values' }],
});
