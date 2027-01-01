import { check, defineFormula, f } from 'formulast';
import { bodyInputs, bodyOf, NASA } from '../_shared/bodies';
import { duration, exactly, G } from '../_shared/common';

export default defineFormula({
  title: 'Orbital period',
  summary:
    'Finds the period and speed of a satellite’s orbit from its altitude, or the altitude for a chosen period.',
  about:
    'Give an altitude above the surface or a period, and leave the other blank. Kepler’s third law then fixes the other. For an elliptical orbit, read the altitude as the semi-major axis minus the body’s radius. The orbiting object is assumed much lighter than the central body, and drag and the pull of other bodies are ignored.',
  tags: [
    'orbital period',
    'kepler',
    'satellite',
    'orbit',
    'geostationary',
    'orbital speed',
    'space',
    'astronomy',
    'how long is one orbit',
  ],
  equation: 'T = 2π·√(r³ ÷ (G·M))\nv = √(G·M ÷ r)\nr = R + altitude',
  sources: [NASA],
  headline: 'solved',
  solve: { inputs: ['altitude', 'period'], count: 1 },
  inputs: {
    ...bodyInputs(),
    altitude: f.optional(f.number({ label: 'Altitude', unit: 'km', min: 0, max: 1e13 })),
    period: f.optional(
      f.number({
        label: 'Orbital period',
        unit: 'hours',
        min: 0.01,
        max: 1e9,
      }),
    ),
  },
  outputs: {
    hours: f.number({ label: 'Orbital period', unit: 'hours' }),
    height: f.number({ label: 'Altitude', unit: 'km' }),
    readable: f.text({ label: 'Period in words' }),
    speed: f.number({ label: 'Orbital speed', unit: 'km/s' }),
    radius: f.number({ label: 'Distance from center', unit: 'km' }),
    perDay: f.number({ label: 'Orbits per day' }),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: ({ body, customMass, customRadius, altitude, period }) => {
    exactly(1, [altitude, period], 'Fill in either the altitude or the period.');
    const b = bodyOf(body, customMass, customRadius);
    const mu = G * b.mass;
    const r =
      altitude !== null
        ? b.radius + altitude * 1000
        : Math.cbrt(mu * ((period! * 3600) / (2 * Math.PI)) ** 2);
    check(
      r >= b.radius,
      'That period is too short. The orbit would lie inside the body.',
      'period',
    );
    const T = 2 * Math.PI * Math.sqrt(r ** 3 / mu);
    return {
      hours: T / 3600,
      height: (r - b.radius) / 1000,
      readable: duration(T),
      speed: Math.sqrt(mu / r) / 1000,
      radius: r / 1000,
      perDay: 86400 / T,
      solved: altitude !== null ? 'hours' : 'height',
    };
  },
  examples: [
    {
      title: 'Space station at 400 km',
      inputs: { altitude: 400 },
      outputs: { hours: 1.54023, speed: 7.67262 },
      tolerance: 0.00001,
    },
    {
      title: 'Geostationary orbit',
      inputs: { period: 23.934444 },
      outputs: { height: 35793.2 },
      tolerance: 0.1,
    },
    {
      title: 'Earth around the Sun',
      inputs: { body: 'sun', altitude: 148904300 },
      outputs: { hours: 8766.38, speed: 29.7844 },
      tolerance: 0.01,
    },
    {
      title: 'Orbit around a custom planet',
      inputs: { body: 'custom', customMass: 12, customRadius: 11000, altitude: 5000 },
      outputs: { hours: 3.94697, speed: 7.07511 },
      tolerance: 0.00001,
    },
  ],
  refusals: [{ inputs: { period: 1 }, message: 'too short' }],
});
