import { defineFormula, f } from 'formulast';
import { CODATA, G } from '../_shared/common';

export default defineFormula({
  title: 'Gravitational force',
  summary: 'Finds the gravitational pull between two masses using Newton’s law of gravitation.',
  about:
    'Every pair of masses attracts with a force that grows with both masses and falls with the square of the distance between their centers. The law treats the bodies as points or uniform spheres. It is accurate for everyday and planetary situations and breaks down near very compact objects such as black holes. Scientific notation such as 5.97e24 works in the fields.',
  tags: [
    'gravity',
    'gravitation',
    'newton',
    'universal gravitation',
    'attraction',
    'space',
    'forces',
    'how strong is gravity',
  ],
  equation: 'F = G·m₁·m₂ ÷ r²\nG = 6.6743 × 10⁻¹¹ m³/(kg·s²)',
  sources: [CODATA],
  inputs: {
    mass1: f.number({ label: 'First mass', unit: 'kg', min: 1e-6, max: 1e45 }),
    mass2: f.number({ label: 'Second mass', unit: 'kg', min: 1e-6, max: 1e45 }),
    distance: f.number({ label: 'Distance between centers', unit: 'm', min: 1e-6, max: 1e27 }),
  },
  outputs: {
    force: f.number({ label: 'Gravitational force', unit: 'N' }),
    accel2: f.number({ label: 'Acceleration of the second mass', unit: 'm/s²' }),
    accel1: f.number({ label: 'Acceleration of the first mass', unit: 'm/s²' }),
    energy: f.number({ label: 'Gravitational potential energy', unit: 'J' }),
  },
  compute: ({ mass1, mass2, distance: r }) => {
    const force = (G * mass1 * mass2) / (r * r);
    return { force, accel2: force / mass2, accel1: force / mass1, energy: -force * r };
  },
  examples: [
    {
      title: 'Earth and Moon',
      inputs: { mass1: 5.9722e24, mass2: 7.346e22, distance: 3.844e8 },
      outputs: { force: 1.98164e20 },
      tolerance: 1e15,
    },
    {
      title: 'Two people a meter apart',
      inputs: { mass1: 70, mass2: 70, distance: 1 },
      outputs: { force: 3.270407e-7 },
      tolerance: 1e-13,
    },
    {
      title: 'Person on Earth’s surface',
      inputs: { mass1: 5.9722e24, mass2: 70, distance: 6.371e6 },
      outputs: { accel2: 9.82, force: 687.4 },
      tolerance: 0.05,
    },
  ],
});
