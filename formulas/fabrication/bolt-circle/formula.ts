import { defineFormula, f, radians } from 'formulast';
import { clean, length, lengthOut, unitsField } from '../_shared/shop';

export default defineFormula({
  title: 'Bolt circle',
  summary: 'Lists the X and Y coordinates of evenly spaced holes around a bolt circle.',
  about:
    'Use this to lay out or program a circular hole pattern on a flange, hub, or cover. Angles start at 0° on the positive X axis (3 o’clock) and run counterclockwise unless you choose clockwise. Y increases upward. The chord is the straight distance between the centers of neighboring holes, which you can check with calipers. For a pattern that covers only part of a circle, set a sweep: the first hole sits at the start angle and the last at the end of the sweep.',
  tags: [
    'bolt hole circle',
    'pitch circle diameter',
    'pcd',
    'bolt pattern',
    'flange holes',
    'hole coordinates',
    'cnc',
    'how to lay out a bolt circle',
  ],
  equation:
    'x = cx + (D ÷ 2) × cos θ\ny = cy + (D ÷ 2) × sin θ\nspacing = 360° ÷ n  (full circle) or sweep ÷ (n − 1)\nchord = D × sin(spacing ÷ 2)',
  sources: [{ title: 'Bolt circle, Wikipedia', url: 'https://en.wikipedia.org/wiki/Bolt_circle' }],
  inputs: {
    units: unitsField(),
    diameter: length('Bolt circle diameter', 1, 20000),
    holes: f.integer({ label: 'Number of holes', min: 2, max: 120 }),
    start: f.number({
      label: 'Start angle',
      unit: '°',
      min: -360,
      max: 360,
      default: 0,
      help: 'Angle of the first hole, counterclockwise from the positive X axis.',
    }),
    direction: f.choice({
      label: 'Direction',
      default: 'ccw',
      options: { ccw: 'Counterclockwise', cw: 'Clockwise' },
    }),
    sweep: f.number({
      label: 'Sweep',
      unit: '°',
      min: 1,
      max: 360,
      default: 360,
      help: 'Leave at 360° for a full circle.',
    }),
    centerX: length('Center X', -20000, 20000, { default: 0, us: 0, advanced: true }),
    centerY: length('Center Y', -20000, 20000, { default: 0, us: 0, advanced: true }),
  },
  outputs: {
    chord: lengthOut('Chord between holes', 3),
    spacing: f.number({ label: 'Angle between holes', unit: '°', decimals: 3 }),
    arc: lengthOut('Arc between holes', 3),
    points: f.table({
      label: 'Hole coordinates',
      columns: {
        hole: f.integer({ label: 'Hole' }),
        at: f.number({ label: 'Angle', unit: '°', decimals: 2 }),
        x: lengthOut('X', 3),
        y: lengthOut('Y', 3),
      },
    }),
  },
  compute: ({ diameter, holes, start, direction, sweep, centerX, centerY }) => {
    const r = diameter / 2;
    const spacing = sweep === 360 ? 360 / holes : sweep / (holes - 1);
    const sign = direction === 'cw' ? -1 : 1;
    const points = Array.from({ length: holes }, (_, k) => {
      const a = start + sign * k * spacing;
      const th = radians(a);
      return {
        hole: k + 1,
        at: clean(((a % 360) + 360) % 360),
        x: clean(centerX + r * Math.cos(th)),
        y: clean(centerY + r * Math.sin(th)),
      };
    });
    return {
      chord: diameter * Math.sin(radians(spacing) / 2),
      spacing,
      arc: r * radians(spacing),
      points,
    };
  },
  examples: [
    {
      title: 'Six holes on a 100 mm circle',
      inputs: { diameter: 100, holes: 6 },
      outputs: {
        chord: 50.0,
        spacing: 60,
        points: [
          { hole: 1, at: 0, x: 50, y: 0 },
          { hole: 2, at: 60, x: 25, y: 43.30127019 },
          { hole: 3, at: 120, x: -25, y: 43.30127019 },
          { hole: 4, at: 180, x: -50, y: 0 },
          { hole: 5, at: 240, x: -25, y: -43.30127019 },
          { hole: 6, at: 300, x: 25, y: -43.30127019 },
        ],
      },
    },
    {
      title: 'Flange holes straddling centerlines',
      inputs: { units: 'us', diameter: 6, holes: 4, start: 45 },
      outputs: {
        chord: 4.242640687,
        spacing: 90,
        points: [
          { hole: 1, at: 45, x: 2.121320344, y: 2.121320344 },
          { hole: 2, at: 135, x: -2.121320344, y: 2.121320344 },
          { hole: 3, at: 225, x: -2.121320344, y: -2.121320344 },
          { hole: 4, at: 315, x: 2.121320344, y: -2.121320344 },
        ],
      },
    },
    {
      title: 'Clockwise from 12 o’clock, offset center',
      inputs: { diameter: 80, holes: 5, start: 90, direction: 'cw', centerX: 100, centerY: 60 },
      outputs: {
        chord: 47.02282018,
        spacing: 72,
        points: [
          { hole: 1, at: 90, x: 100, y: 100 },
          { hole: 2, at: 18, x: 138.0422607, y: 72.36067977 },
          { hole: 3, at: 306, x: 123.5114101, y: 27.63932022 },
          { hole: 4, at: 234, x: 76.48858991, y: 27.63932022 },
          { hole: 5, at: 162, x: 61.95773935, y: 72.36067977 },
        ],
      },
    },
    {
      title: 'Five holes over a half circle',
      inputs: { diameter: 200, holes: 5, sweep: 180 },
      outputs: {
        chord: 76.53668647,
        spacing: 45,
        points: [
          { hole: 1, at: 0, x: 100, y: 0 },
          { hole: 2, at: 45, x: 70.71067812, y: 70.71067812 },
          { hole: 3, at: 90, x: 0, y: 100 },
          { hole: 4, at: 135, x: -70.71067812, y: 70.71067812 },
          { hole: 5, at: 180, x: -100, y: 0 },
        ],
      },
    },
  ],
});
