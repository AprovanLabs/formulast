import { defineFormula, f } from 'formulast';
import { gravity } from '../_shared/common';

export default defineFormula({
  title: 'Kinetic and potential energy',
  summary: 'Works out the energy an object has from its motion and from its height.',
  about:
    'Kinetic energy grows with the square of speed, so doubling speed quadruples it. Gravitational potential energy grows in step with height above whatever level you call zero. The speed at ground level assumes all of that energy turns into motion with nothing lost to friction or drag.',
  tags: [
    'kinetic energy',
    'potential energy',
    'mechanical energy',
    'energy',
    'joules',
    'gravity',
    'work',
    'how much energy',
  ],
  equation: 'KE = ½·m·v²\nPE = m·g·h\nspeed at ground = √(v² + 2·g·h)',
  inputs: {
    mass: f.number({ label: 'Mass', unit: 'kg', min: 1e-6, max: 1e12 }),
    speed: f.number({ label: 'Speed', unit: 'm/s', min: 0, max: 1e6, default: 0 }),
    height: f.number({ label: 'Height', unit: 'm', min: 0, max: 1e6, default: 0 }),
    gravity: gravity(),
  },
  outputs: {
    total: f.number({ label: 'Total mechanical energy', unit: 'J' }),
    kinetic: f.number({ label: 'Kinetic energy', unit: 'J' }),
    potential: f.number({ label: 'Potential energy', unit: 'J' }),
    wattHours: f.number({ label: 'Total in watt-hours', unit: 'Wh' }),
    groundSpeed: f.number({ label: 'Speed if it reached ground level', unit: 'm/s' }),
    equivalentHeight: f.number({ label: 'Height with the same energy', unit: 'm' }),
  },
  compute: ({ mass, speed, height, gravity: g }) => {
    const kinetic = 0.5 * mass * speed * speed;
    const potential = mass * g * height;
    const total = kinetic + potential;
    return {
      total,
      kinetic,
      potential,
      wattHours: total / 3600,
      groundSpeed: Math.sqrt(speed * speed + 2 * g * height),
      equivalentHeight: height + (speed * speed) / (2 * g),
    };
  },
  examples: [
    {
      title: 'Cyclist on a hill',
      inputs: { mass: 70, speed: 5, height: 10 },
      outputs: { kinetic: 875, potential: 6864.655, total: 7739.655, groundSpeed: 14.8705 },
      tolerance: 0.001,
    },
    {
      title: 'Car at highway speed',
      inputs: { mass: 1500, speed: 30, height: 0 },
      outputs: { kinetic: 675000, potential: 0, wattHours: 187.5 },
    },
  ],
});
