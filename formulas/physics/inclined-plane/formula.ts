import { defineFormula, degrees, f, radians } from 'formulast';
import { gravity } from '../_shared/common';

export default defineFormula({
  title: 'Inclined plane',
  summary:
    'Works out the forces on an object resting on a ramp and how fast it accelerates downhill.',
  about:
    'Gravity pulls the object along the slope while friction resists. The object stays put until the slope is steeper than the angle whose tangent equals the coefficient of friction, whatever its mass. One coefficient stands in for both static and sliding friction, so a real object that starts moving usually accelerates a little faster. The push uphill is the steady force needed to move it at constant speed.',
  tags: [
    'inclined plane',
    'ramp',
    'slope',
    'friction',
    'normal force',
    'forces',
    'mechanics',
    'will it slide down',
  ],
  equation:
    'N = m·g·cos θ\ndownhill pull = m·g·sin θ\nfriction ≤ μ·N\na = g·(sin θ − μ·cos θ)\nsteepest angle at rest = arctan μ',
  inputs: {
    mass: f.number({ label: 'Mass', unit: 'kg', min: 1e-6, max: 1e9 }),
    angle: f.number({ label: 'Slope angle', unit: '°', min: 0, max: 89 }),
    friction: f.number({
      label: 'Coefficient of friction',
      min: 0,
      max: 3,
      step: 0.05,
      default: 0.3,
      help: 'About 0.05 for ice, 0.3 for wood on wood, 0.7 for rubber on dry concrete.',
    }),
    gravity: gravity(),
  },
  outputs: {
    acceleration: f.number({ label: 'Acceleration downhill', unit: 'm/s²', decimals: 2 }),
    outcome: f.text({ label: 'What happens' }),
    pull: f.number({ label: 'Pull along the slope', unit: 'N' }),
    normal: f.number({ label: 'Normal force', unit: 'N' }),
    frictionForce: f.number({ label: 'Friction force', unit: 'N' }),
    slipAngle: f.number({ label: 'Steepest angle before sliding', unit: '°', decimals: 1 }),
    push: f.number({ label: 'Force to push it uphill', unit: 'N' }),
  },
  compute: ({ mass, angle, friction: mu, gravity: g }) => {
    const w = mass * g;
    const pull = w * Math.sin(radians(angle));
    const normal = w * Math.cos(radians(angle));
    const limit = mu * normal;
    const slides = pull > limit;
    return {
      acceleration: slides ? (pull - limit) / mass : 0,
      outcome: slides ? 'Slides down' : 'Stays in place',
      pull,
      normal,
      frictionForce: Math.min(pull, limit),
      slipAngle: degrees(Math.atan(mu)),
      push: pull + limit,
    };
  },
  examples: [
    {
      title: 'Crate on a 30° ramp',
      inputs: { mass: 20, angle: 30, friction: 0.3 },
      outputs: {
        normal: 169.856,
        pull: 98.0665,
        frictionForce: 50.9568,
        acceleration: 2.35548,
        push: 149.023,
        outcome: 'Slides down',
      },
      tolerance: 0.001,
    },
    {
      title: 'Box holding on a gentle slope',
      inputs: { mass: 10, angle: 10, friction: 0.5 },
      outputs: {
        normal: 96.5766,
        frictionForce: 17.0291,
        acceleration: 0,
        push: 65.3174,
        outcome: 'Stays in place',
      },
      tolerance: 0.001,
    },
  ],
});
