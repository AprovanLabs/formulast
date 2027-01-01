import { check, defineFormula, f, radians, steps } from 'formulast';

export default defineFormula({
  title: 'Projectile motion',
  summary: 'Finds how far, how high, and how long a launched object flies.',
  about:
    'Follows an object launched at a given speed and angle from a height above flat ground. Only gravity acts on it, so the result ignores air resistance and overstates the range of light or fast objects. Change gravity to try another planet.',
  tags: ['trajectory', 'ballistics', 'kinematics', 'range', 'launch angle', 'gravity'],
  equation:
    'x(t) = v·cos θ·t\ny(t) = h + v·sin θ·t − ½·g·t²\ntime of flight = (v·sin θ + √((v·sin θ)² + 2gh)) ÷ g',
  inputs: {
    speed: f.number({ label: 'Launch speed', unit: 'm/s', min: 0, max: 10000 }),
    angle: f.number({
      label: 'Launch angle',
      unit: '°',
      min: -90,
      max: 90,
      help: 'Above the horizontal.',
    }),
    height: f.number({ label: 'Launch height', unit: 'm', min: 0, max: 100000, default: 0 }),
    gravity: f.number({
      label: 'Gravity',
      unit: 'm/s²',
      min: 0.01,
      max: 1000,
      default: 9.80665,
      advanced: true,
    }),
  },
  outputs: {
    range: f.number({ label: 'Range', unit: 'm', decimals: 2 }),
    peak: f.number({ label: 'Maximum height', unit: 'm', decimals: 2 }),
    time: f.number({ label: 'Time of flight', unit: 's', decimals: 2 }),
    impact: f.number({ label: 'Impact speed', unit: 'm/s', decimals: 2 }),
    path: f.table({
      label: 'Path',
      columns: {
        x: f.number({ label: 'Distance', unit: 'm', decimals: 2 }),
        y: f.number({ label: 'Height', unit: 'm', decimals: 2 }),
      },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'x', y: ['y'], title: 'Trajectory' },
  compute: ({ speed, angle, height, gravity: g }) => {
    const t = radians(angle);
    const vx = Math.abs(angle) === 90 ? 0 : speed * Math.cos(t);
    const vy = speed * Math.sin(t);
    const time = (vy + Math.sqrt(vy * vy + 2 * g * height)) / g;
    check(time > 0, 'Launched like this from the ground, the object never leaves it.', 'angle');
    return {
      range: vx * time,
      peak: height + (vy > 0 ? (vy * vy) / (2 * g) : 0),
      time,
      impact: Math.sqrt(speed * speed + 2 * g * height),
      path: steps(0, time, 41).map((s) => ({
        x: vx * s,
        y: Math.max(0, height + vy * s - 0.5 * g * s * s),
      })),
    };
  },
  examples: [
    {
      title: 'Thrown ball',
      inputs: { speed: 20, angle: 40, height: 1.8 },
      outputs: { range: 42.21, peak: 10.23, time: 2.76 },
      tolerance: 0.01,
    },
    {
      title: 'Classic 45°',
      inputs: { speed: 10, angle: 45, gravity: 10 },
      outputs: { range: 10, peak: 2.5 },
    },
    {
      title: 'Dropped from 20 m',
      inputs: { speed: 0, angle: 0, height: 20, gravity: 10 },
      outputs: { time: 2, impact: 20, range: 0 },
    },
  ],
  refusals: [{ inputs: { speed: 10, angle: 0 }, message: 'never leaves' }],
});
