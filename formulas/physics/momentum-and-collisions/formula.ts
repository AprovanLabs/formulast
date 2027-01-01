import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Momentum and collisions',
  summary: 'Finds the velocities after a head-on collision and the kinetic energy lost.',
  about:
    'Two objects meet along one line, with the first on the left. Positive velocity points right. Total momentum is always conserved. The coefficient of restitution sets how bouncy the collision is: 1 keeps all kinetic energy, 0 makes the objects move off together, and real collisions fall in between.',
  tags: [
    'momentum',
    'collision',
    'elastic collision',
    'inelastic collision',
    'restitution',
    'impulse',
    'energy',
    'what happens in a collision',
  ],
  equation:
    'm₁u₁ + m₂u₂ = m₁v₁ + m₂v₂\ne = (v₂ − v₁) ÷ (u₁ − u₂)\nv₁ = (m₁u₁ + m₂u₂ + m₂e(u₂ − u₁)) ÷ (m₁ + m₂)\nv₂ = (m₁u₁ + m₂u₂ + m₁e(u₁ − u₂)) ÷ (m₁ + m₂)',
  inputs: {
    mass1: f.number({ label: 'First mass', unit: 'kg', min: 1e-6, max: 1e12 }),
    velocity1: f.number({ label: 'First velocity', unit: 'm/s', min: -1e6, max: 1e6 }),
    mass2: f.number({ label: 'Second mass', unit: 'kg', min: 1e-6, max: 1e12 }),
    velocity2: f.number({ label: 'Second velocity', unit: 'm/s', min: -1e6, max: 1e6, default: 0 }),
    restitution: f.number({
      label: 'Coefficient of restitution',
      min: 0,
      max: 1,
      step: 0.1,
      default: 1,
      help: '1 is perfectly elastic, 0 means they stick together.',
    }),
  },
  outputs: {
    after1: f.number({ label: 'First velocity after', unit: 'm/s' }),
    after2: f.number({ label: 'Second velocity after', unit: 'm/s' }),
    momentum: f.number({ label: 'Total momentum', unit: 'kg·m/s' }),
    impulse: f.number({ label: 'Impulse exchanged', unit: 'N·s' }),
    energyBefore: f.number({ label: 'Kinetic energy before', unit: 'J' }),
    energyLost: f.number({ label: 'Kinetic energy lost', unit: 'J' }),
    lostShare: f.percent({ label: 'Share of energy lost', decimals: 1 }),
  },
  compute: ({ mass1: m1, velocity1: u1, mass2: m2, velocity2: u2, restitution: e }) => {
    check(
      u1 > u2,
      'The first object must move toward the second, so its velocity must be larger.',
      'velocity1',
    );
    const M = m1 + m2;
    const momentum = m1 * u1 + m2 * u2;
    const after1 = (momentum + m2 * e * (u2 - u1)) / M;
    const after2 = (momentum + m1 * e * (u1 - u2)) / M;
    const energyBefore = 0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2;
    const energyLost = ((0.5 * m1 * m2) / M) * (1 - e * e) * (u1 - u2) ** 2;
    return {
      after1,
      after2,
      momentum,
      impulse: m1 * (u1 - after1),
      energyBefore,
      energyLost,
      lostShare: (100 * energyLost) / energyBefore,
    };
  },
  examples: [
    {
      title: 'Two cars bumping',
      inputs: { mass1: 1200, velocity1: 10, mass2: 1500, velocity2: 0, restitution: 0.2 },
      outputs: { after1: 3.33333, after2: 5.33333, energyLost: 32000, impulse: 8000 },
      tolerance: 0.0001,
    },
    {
      title: 'Equal billiard balls',
      inputs: { mass1: 0.17, velocity1: 2, mass2: 0.17, restitution: 1 },
      outputs: { after1: 0, after2: 2, energyLost: 0, impulse: 0.34 },
    },
    {
      title: 'Carts that couple together',
      inputs: { mass1: 3, velocity1: 4, mass2: 1, velocity2: -2, restitution: 0 },
      outputs: { after1: 2.5, after2: 2.5, energyBefore: 26, energyLost: 13.5 },
    },
  ],
  refusals: [{ inputs: { mass1: 1, velocity1: 1, mass2: 1, velocity2: 2 }, message: 'toward' }],
});
