import { defineFormula, f } from 'formulast';
import { BODIES, bodyInputs, bodyOf, NASA } from '../_shared/bodies';
import { CODATA, G } from '../_shared/common';

export default defineFormula({
  title: 'Escape velocity',
  summary:
    'Finds the escape velocity and surface gravity of a planet, the Moon, the Sun, or a custom body.',
  about:
    'Escape velocity is the launch speed that lets an unpowered object coast away from a body forever. It depends on the body’s mass and the distance from its center, and not on the mass of what is launched. The body is treated as a lone, non-rotating sphere without an atmosphere. For the giant planets the surface is the 1 bar level.',
  tags: [
    'escape velocity',
    'surface gravity',
    'planets',
    'gravity',
    'space',
    'orbit',
    'astronomy',
    'how fast to escape a planet',
  ],
  equation: 'v escape = √(2·G·M ÷ r)\ng = G·M ÷ r²\nv orbit = √(G·M ÷ r)',
  sources: [NASA, CODATA],
  inputs: {
    ...bodyInputs(),
    altitude: f.number({
      label: 'Altitude above the surface',
      unit: 'km',
      min: 0,
      max: 1e12,
      default: 0,
    }),
  },
  outputs: {
    escape: f.number({ label: 'Escape velocity', unit: 'km/s', decimals: 2 }),
    gravity: f.number({ label: 'Gravity at that height', unit: 'm/s²' }),
    relative: f.number({ label: 'Gravity compared with Earth’s surface', unit: '×', decimals: 2 }),
    orbital: f.number({ label: 'Circular orbit speed', unit: 'km/s', decimals: 2 }),
    bodies: f.table({
      label: 'Escape velocity by body',
      columns: {
        name: f.text({ label: 'Body' }),
        escape: f.number({ label: 'Escape velocity', unit: 'km/s', decimals: 2 }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'bodies',
    x: 'name',
    y: ['escape'],
    title: 'From the surface of each world',
  },
  compute: ({ body, customMass, customRadius, altitude }) => {
    const b = bodyOf(body, customMass, customRadius);
    const r = b.radius + altitude * 1000;
    const mu = G * b.mass;
    const earth = (G * BODIES.earth.mass * 1e24) / (BODIES.earth.radius * 1000) ** 2;
    return {
      escape: Math.sqrt((2 * mu) / r) / 1000,
      gravity: mu / (r * r),
      relative: mu / (r * r) / earth,
      orbital: Math.sqrt(mu / r) / 1000,
      bodies: Object.values(BODIES)
        .filter((x) => x.name !== 'Sun')
        .map((x) => ({
          name: x.name,
          escape: Math.sqrt((2 * G * x.mass * 1e24) / (x.radius * 1000)) / 1000,
        }))
        .sort((x, y) => x.escape - y.escape),
    };
  },
  examples: [
    {
      title: 'Earth',
      inputs: { body: 'earth' },
      outputs: { escape: 11.186, gravity: 9.82 },
      tolerance: 0.002,
    },
    {
      title: 'Mars',
      inputs: { body: 'mars' },
      outputs: { escape: 5.03, gravity: 3.73 },
      tolerance: 0.006,
    },
    { title: 'Moon', inputs: { body: 'moon' }, outputs: { escape: 2.38 }, tolerance: 0.005 },
    {
      title: 'Sun',
      inputs: { body: 'sun' },
      outputs: { escape: 617.6, gravity: 274 },
      tolerance: 0.2,
    },
    {
      title: 'Custom body the size of Ceres',
      inputs: { body: 'custom', customMass: 0.000939, customRadius: 470 },
      outputs: { escape: 0.516418, gravity: 0.283711 },
      tolerance: 0.000001,
    },
  ],
  refusals: [{ inputs: { body: 'custom' }, message: 'mass' }],
});
