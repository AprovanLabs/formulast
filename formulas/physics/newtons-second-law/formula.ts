import { check, defineFormula, f } from 'formulast';
import { G0, missing, textbook } from '../_shared/mechanics';

export default defineFormula({
  title: 'Force, mass, and acceleration',
  summary:
    'Solves Newton’s second law, F = ma, for whichever of force, mass, or acceleration is missing.',
  about:
    'The net force on an object equals its mass times its acceleration. Give any two and the third follows. Use the net force, which is what remains after friction, drag, and other opposing forces are subtracted. A negative sign means the opposite direction. The mass is assumed constant, and the law holds well below the speed of light.',
  tags: [
    'f=ma',
    'newtons second law',
    'force',
    'acceleration',
    'net force',
    'how much force',
    'newton',
    'mechanics',
    'what is the acceleration',
  ],
  equation: 'F = m·a\na = F ÷ m\nm = F ÷ a\nweight = m·g',
  sources: [textbook(1, '5-3-newtons-second-law', 'Newton’s Second Law')],
  solve: { inputs: ['force', 'mass', 'acceleration'], count: 2 },
  headline: 'solved',
  inputs: {
    force: f.optional(f.number({ label: 'Net force', unit: 'N', min: -1e15, max: 1e15 })),
    mass: f.optional(f.number({ label: 'Mass', unit: 'kg', min: 1e-30, max: 1e30 })),
    acceleration: f.optional(
      f.number({ label: 'Acceleration', unit: 'm/s²', min: -1e15, max: 1e15 }),
    ),
  },
  outputs: {
    netForce: f.number({ label: 'Net force', unit: 'N' }),
    bodyMass: f.number({ label: 'Mass', unit: 'kg' }),
    accel: f.number({ label: 'Acceleration', unit: 'm/s²' }),
    inG: f.number({ label: 'Acceleration in g', unit: 'g' }),
    weight: f.number({ label: 'Weight on Earth', unit: 'N' }),
    poundForce: f.number({ label: 'Net force in pounds-force', unit: 'lbf' }),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: ({ force, mass, acceleration }) => {
    const blank = missing(
      { force, mass, acceleration },
      'Give exactly two of force, mass, and acceleration.',
    );
    if (blank === 'mass') {
      check(acceleration !== 0, 'Mass can’t be found from zero acceleration.', 'acceleration');
      check(
        force! / acceleration! > 0,
        'Force and acceleration must point the same way and be nonzero.',
        'force',
      );
    }
    const m = mass ?? force! / acceleration!;
    const F = force ?? m * acceleration!;
    const a = acceleration ?? F / m;
    return {
      netForce: F,
      bodyMass: m,
      accel: a,
      inG: a / G0,
      weight: m * G0,
      poundForce: F / 4.4482216152605,
      solved: { force: 'netForce', mass: 'bodyMass', acceleration: 'accel' }[blank],
    };
  },
  examples: [
    {
      title: 'Car pulling away',
      inputs: { mass: 1500, acceleration: 2.5 },
      outputs: { netForce: 3750, inG: 0.254929053, poundForce: 843.033537 },
    },
    { title: 'Pushing a cart', inputs: { force: 60, mass: 24 }, outputs: { accel: 2.5 } },
    {
      title: 'Mass from a measured push',
      inputs: { force: 18, acceleration: 4 },
      outputs: { bodyMass: 4.5, weight: 44.129925 },
    },
    { title: 'Braking', inputs: { force: -3000, mass: 1200 }, outputs: { accel: -2.5 } },
  ],
  refusals: [
    { inputs: { force: 10 }, message: 'exactly two' },
    { inputs: { force: 10, acceleration: -2 }, message: 'same way' },
  ],
});
