import { check, defineFormula, f } from 'formulast';
import { duration } from '../_shared/common';

export default defineFormula({
  title: 'Centripetal force',
  summary: 'Finds the inward force and acceleration needed to follow a circular path.',
  about:
    'Anything moving in a circle needs a pull toward the center, supplied by a string, by tire grip, or by gravity. Give the motion as a speed along the path or as revolutions per minute. The result assumes steady speed on a flat circle. The friction needed applies to a vehicle turning on a level road.',
  tags: [
    'centripetal force',
    'circular motion',
    'centrifugal',
    'rpm',
    'rotation',
    'g-force',
    'forces',
    'force in circular motion',
  ],
  equation: 'F = m·v² ÷ r\na = v² ÷ r\nv = 2π·r·rpm ÷ 60',
  inputs: {
    mass: f.number({ label: 'Mass', unit: 'kg', min: 1e-6, max: 1e12 }),
    radius: f.number({ label: 'Radius', unit: 'm', min: 1e-4, max: 1e9 }),
    rateUnit: f.choice({
      label: 'Given as',
      default: 'ms',
      options: { ms: 'Speed in m/s', kmh: 'Speed in km/h', rpm: 'Revolutions per minute' },
    }),
    rate: f.number({
      label: 'Speed',
      unit: 'm/s',
      min: 0,
      max: 1e7,
      follows: {
        rateUnit: { kmh: { unit: 'km/h' }, rpm: { label: 'Rotation rate', unit: 'rpm' } },
      },
    }),
  },
  outputs: {
    force: f.number({ label: 'Centripetal force', unit: 'N' }),
    acceleration: f.number({ label: 'Centripetal acceleration', unit: 'm/s²' }),
    gForce: f.number({ label: 'Acceleration in g', unit: 'g' }),
    speed: f.number({ label: 'Speed along the path', unit: 'm/s' }),
    rpm: f.number({ label: 'Rotation rate', unit: 'rpm' }),
    period: f.optional(f.text({ label: 'Time per revolution' })),
    grip: f.number({ label: 'Friction coefficient to hold a flat turn', decimals: 2 }),
  },
  compute: ({ mass, radius, rate, rateUnit }) => {
    const speed =
      rateUnit === 'ms'
        ? rate
        : rateUnit === 'kmh'
          ? rate / 3.6
          : (2 * Math.PI * radius * rate) / 60;
    check(speed < 3e7, 'That speed is too close to the speed of light for this formula.', 'rate');
    const acceleration = (speed * speed) / radius;
    const gForce = acceleration / 9.80665;
    return {
      force: mass * acceleration,
      acceleration,
      gForce,
      speed,
      rpm: (speed / (2 * Math.PI * radius)) * 60,
      period: speed > 0 ? duration((2 * Math.PI * radius) / speed) : null,
      grip: gForce,
    };
  },
  examples: [
    {
      title: 'Car rounding a bend',
      inputs: { mass: 1000, radius: 50, rate: 54, rateUnit: 'kmh' },
      outputs: { force: 4500, acceleration: 4.5, gForce: 0.458872, speed: 15 },
      tolerance: 0.00001,
    },
    {
      title: 'Coin on a record',
      inputs: { mass: 0.02, radius: 0.15, rate: 45, rateUnit: 'rpm' },
      outputs: { force: 0.0666198, speed: 0.706858, rpm: 45 },
      tolerance: 0.000001,
    },
    {
      title: 'Ball on a string',
      inputs: { mass: 0.5, radius: 2, rate: 4 },
      outputs: { force: 4, acceleration: 8 },
    },
  ],
});
