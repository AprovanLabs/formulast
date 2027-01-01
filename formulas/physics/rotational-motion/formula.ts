import { check, defineFormula, f } from 'formulast';
import { asked, need, textbook } from '../_shared/mechanics';

// Share of m·r² for shapes turning about their usual axis.
const SHAPES = {
  disk: ['Solid disk or cylinder, about its axis', 0.5],
  hoop: ['Thin hoop or ring, about its axis', 1],
  sphere: ['Solid sphere, about a diameter', 0.4],
  shell: ['Thin spherical shell, about a diameter', 2 / 3],
  point: ['Point mass on a light arm', 1],
  rodCenter: ['Thin rod, about its center', 1 / 12],
  rodEnd: ['Thin rod, about one end', 1 / 3],
} as const;
type Shape = keyof typeof SHAPES | 'tube' | 'custom';
const shaped = [...Object.keys(SHAPES), 'tube'];

export default defineFormula({
  title: 'Rotational motion',
  summary:
    'Finds the moment of inertia, angular momentum, and rotational energy of a spinning object.',
  about:
    'Moment of inertia measures how hard an object is to spin up, and it grows quickly as mass sits farther from the axis. Pick a shape or enter a known value. Mass is assumed evenly spread through the shape. Add a torque to see how quickly the spin speeds up. This is the mass moment of inertia; the bending stiffness of a beam cross-section is a different quantity.',
  tags: [
    'moment of inertia',
    'angular momentum',
    'rotational kinetic energy',
    'angular velocity',
    'rotational inertia',
    'angular acceleration',
    'spinning',
    'radius of gyration',
  ],
  equation:
    'I = k·m·r² (disk ½, hoop 1, sphere ⅖, shell ⅔)\nrod: I = m·L² ÷ 12 (center), m·L² ÷ 3 (end)\ntube: I = ½·m·(R² + r²)\nω = 2π·rpm ÷ 60\nL = I·ω\nE = ½·I·ω²\nα = τ ÷ I',
  sources: [
    textbook(
      1,
      '10-4-moment-of-inertia-and-rotational-kinetic-energy',
      'Moment of Inertia and Rotational Kinetic Energy',
    ),
    textbook(1, '11-2-angular-momentum', 'Angular Momentum'),
  ],
  inputs: {
    shape: f.choice<Shape>({
      label: 'Shape',
      default: 'disk',
      options: {
        ...Object.fromEntries(Object.entries(SHAPES).map(([k, [n]]) => [k, n])),
        tube: 'Thick-walled tube, about its axis',
        custom: 'Known moment of inertia',
      } as Record<Shape, string>,
    }),
    mass: asked('Mass', 'kg', 1e-9, 1e15, { shape: shaped }),
    radius: f.optional(
      f.number({
        label: 'Radius',
        unit: 'm',
        min: 1e-6,
        max: 1e8,
        when: { shape: shaped },
        follows: {
          shape: {
            rodCenter: { label: 'Length of rod' },
            rodEnd: { label: 'Length of rod' },
            tube: { label: 'Outer radius' },
            point: { label: 'Distance from axis' },
          },
        },
      }),
    ),
    inner: asked('Inner radius', 'm', 0, 1e8, { shape: 'tube' }),
    known: asked('Moment of inertia', 'kg·m²', 1e-15, 1e30, { shape: 'custom' }),
    speed: f.number({
      label: 'Spin rate',
      unit: 'rpm',
      min: 0,
      max: 1e9,
      follows: { speedUnit: { rad: { unit: 'rad/s' }, rps: { unit: 'rev/s' } } },
    }),
    speedUnit: f.choice({
      label: 'Spin rate unit',
      default: 'rpm',
      options: { rpm: 'rpm', rad: 'rad/s', rps: 'rev/s' },
    }),
    torque: f.optional(
      f.number({ label: 'Applied torque', unit: 'N·m', min: 0, max: 1e15, advanced: true }),
    ),
  },
  outputs: {
    inertia: f.number({ label: 'Moment of inertia', unit: 'kg·m²' }),
    energy: f.number({ label: 'Rotational kinetic energy', unit: 'J' }),
    momentum: f.number({ label: 'Angular momentum', unit: 'kg·m²/s' }),
    omega: f.number({ label: 'Angular velocity', unit: 'rad/s' }),
    rim: f.optional(f.number({ label: 'Speed at the outer edge', unit: 'm/s' })),
    gyration: f.optional(f.number({ label: 'Radius of gyration', unit: 'm' })),
    alpha: f.optional(f.number({ label: 'Angular acceleration', unit: 'rad/s²' })),
  },
  compute: ({ shape, mass, radius, inner, known, speed, speedUnit, torque }) => {
    const omega =
      speedUnit === 'rad' ? speed : (2 * Math.PI * speed) / (speedUnit === 'rpm' ? 60 : 1);
    let I: number;
    let rim: number | null = null;
    let gyration: number | null = null;
    if (shape === 'custom') I = need(known, 'known', 'the moment of inertia');
    else {
      const m = need(mass, 'mass', 'the mass');
      const r = need(radius, 'radius', 'the size');
      if (shape === 'tube') {
        const ri = need(inner, 'inner', 'the inner radius');
        check(ri <= r, 'The inner radius can’t exceed the outer radius.', 'inner');
        I = 0.5 * m * (r * r + ri * ri);
      } else I = SHAPES[shape][1] * m * r * r;
      rim = omega * (shape === 'rodCenter' ? r / 2 : r);
      gyration = Math.sqrt(I / m);
    }
    return {
      inertia: I,
      energy: 0.5 * I * omega * omega,
      momentum: I * omega,
      omega,
      rim,
      gyration,
      alpha: torque === null ? null : torque / I,
    };
  },
  examples: [
    {
      title: 'Spinning disk',
      inputs: { mass: 10, radius: 0.3, speed: 600 },
      outputs: { inertia: 0.45, omega: 62.8318531, energy: 888.264396, momentum: 28.2743339 },
    },
    {
      title: 'Baton twirling about its center',
      inputs: { shape: 'rodCenter', mass: 0.5, radius: 0.8, speed: 5, speedUnit: 'rps' },
      outputs: { inertia: 0.0266666667, rim: 12.5663706 },
    },
    {
      title: 'Rod swinging about one end',
      inputs: { shape: 'rodEnd', mass: 3, radius: 2, speed: 4, speedUnit: 'rad', torque: 8 },
      outputs: { inertia: 4, momentum: 16, energy: 32, alpha: 2 },
    },
    {
      title: 'Solid ball',
      inputs: { shape: 'sphere', mass: 5, radius: 0.2, speed: 10, speedUnit: 'rad' },
      outputs: { inertia: 0.08, energy: 4 },
    },
    {
      title: 'Hollow ball',
      inputs: { shape: 'shell', mass: 0.6, radius: 0.12, speed: 120 },
      outputs: { inertia: 0.00576 },
    },
    {
      title: 'Thick tube',
      inputs: { shape: 'tube', mass: 8, radius: 0.5, inner: 0.3, speed: 300 },
      outputs: { inertia: 1.36 },
    },
    {
      title: 'Mass on a string',
      inputs: { shape: 'point', mass: 2, radius: 1.5, speed: 3, speedUnit: 'rad' },
      outputs: { inertia: 4.5, momentum: 13.5 },
    },
    {
      title: 'Known inertia',
      inputs: { shape: 'custom', known: 2.5, speed: 20, speedUnit: 'rad' },
      outputs: { energy: 500, rim: null },
    },
  ],
  refusals: [
    { inputs: { shape: 'tube', mass: 1, radius: 1, inner: 2, speed: 1 }, message: 'inner radius' },
  ],
});
