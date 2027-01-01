import { defineFormula, f, radians } from 'formulast';
import { asked, clean, MU0, NIST, need, QE, textbook } from '../_shared/mechanics';

const PARTICLES = {
  proton: [1, 1.67262192595e-27],
  electron: [-1, 9.1093837139e-31],
  alpha: [2, 6.644657345e-27],
} as const;

export default defineFormula({
  title: 'Magnetic force',
  summary:
    'Finds the magnetic force on a moving charge or a wire, and the field made by wires, loops, and coils.',
  about:
    'A magnetic field pushes sideways on moving charges and on currents. The push is strongest when the motion crosses the field at right angles and vanishes when it runs along the field. Currents also create fields of their own. The wire results assume long straight wires, the loop result is at its center, and the solenoid result holds well inside a coil much longer than it is wide. Particle paths ignore relativity, so keep speeds well below 300,000 km/s.',
  tags: [
    'magnetic force',
    'lorentz force',
    'magnetic field',
    'solenoid',
    'force on a wire',
    'cyclotron radius',
    'parallel wires',
    'biot-savart',
    'ampere law',
  ],
  equation:
    'charge: F = q·v·B·sin θ, r = m·v·sin θ ÷ (|q|·B)\nwire: F = I·L·B·sin θ\naround a wire: B = μ₀·I ÷ (2π·r)\nparallel wires: F/L = μ₀·I₁·I₂ ÷ (2π·d)\nloop center: B = μ₀·N·I ÷ (2R)\nsolenoid: B = μ₀·μᵣ·(N ÷ L)·I',
  sources: [
    textbook(
      2,
      '11-3-motion-of-a-charged-particle-in-a-magnetic-field',
      'Motion of a Charged Particle in a Magnetic Field',
    ),
    textbook(2, '12-6-solenoids-and-toroids', 'Solenoids and Toroids'),
    NIST,
  ],
  headline: { mode: { around: 'b', loop: 'b', solenoid: 'b', pair: 'perMeter' } },
  inputs: {
    mode: f.choice({
      label: 'Situation',
      default: 'charge',
      options: {
        charge: 'Force on a moving charge',
        wire: 'Force on a current-carrying wire',
        around: 'Field around a straight wire',
        pair: 'Force between parallel wires',
        loop: 'Field at the center of a loop',
        solenoid: 'Field inside a solenoid',
      },
    }),
    particle: f.choice({
      label: 'Particle',
      default: 'proton',
      options: {
        proton: 'Proton',
        electron: 'Electron',
        alpha: 'Alpha particle',
        custom: 'Custom',
      },
      when: { mode: 'charge' },
    }),
    charge: asked('Charge', 'µC', -1e9, 1e9, { mode: 'charge', particle: 'custom' }),
    mass: asked(
      'Mass',
      'g',
      1e-30,
      1e9,
      { mode: 'charge', particle: 'custom' },
      'Optional, for the radius of the path.',
    ),
    speed: asked('Speed', 'km/s', 0, 299000, { mode: 'charge' }),
    current: asked('Current', 'A', 0, 1e9, {
      mode: ['wire', 'around', 'pair', 'loop', 'solenoid'],
    }),
    current2: asked('Current in the second wire', 'A', 0, 1e9, { mode: 'pair' }),
    sameWay: f.boolean({
      label: 'Currents flow the same way',
      default: true,
      when: { mode: 'pair' },
    }),
    field: asked(
      'Magnetic field',
      'T',
      0,
      1e6,
      { mode: ['charge', 'wire'] },
      '1 T = 10,000 gauss. Earth’s field is about 0.00005 T.',
    ),
    angle: f.number({
      label: 'Angle to the field',
      unit: '°',
      min: 0,
      max: 180,
      default: 90,
      when: { mode: ['charge', 'wire'] },
    }),
    length: f.optional(
      f.number({
        label: 'Length of wire in the field',
        unit: 'cm',
        min: 1e-4,
        max: 1e8,
        when: { mode: ['wire', 'solenoid'] },
        follows: { mode: { solenoid: { label: 'Length of the coil' } } },
      }),
    ),
    distance: f.optional(
      f.number({
        label: 'Distance from the wire',
        unit: 'cm',
        min: 1e-4,
        max: 1e8,
        when: { mode: ['around', 'pair', 'loop'] },
        follows: {
          mode: {
            pair: { label: 'Distance between wires' },
            loop: { label: 'Radius of the loop' },
          },
        },
      }),
    ),
    turns: f.integer({
      label: 'Number of turns',
      min: 1,
      max: 1e7,
      default: 1,
      when: { mode: ['loop', 'solenoid'] },
      follows: { mode: { solenoid: { default: 500 } } },
    }),
    core: f.number({
      label: 'Relative permeability of the core',
      min: 1,
      max: 1e6,
      default: 1,
      when: { mode: 'solenoid' },
      advanced: true,
      help: '1 for air. Iron cores saturate near 1.5–2 T.',
    }),
  },
  outputs: {
    force: f.optional(f.number({ label: 'Force', unit: 'N' })),
    b: f.optional(f.number({ label: 'Magnetic field', unit: 'T' })),
    gauss: f.optional(f.number({ label: 'Magnetic field in gauss', unit: 'G' })),
    perMeter: f.optional(f.number({ label: 'Force per meter of wire', unit: 'N/m' })),
    kind: f.optional(f.text({ label: 'Interaction' })),
    radius: f.optional(f.number({ label: 'Radius of the circular path', unit: 'm' })),
    period: f.optional(f.number({ label: 'Time for one orbit', unit: 's' })),
    accel: f.optional(f.number({ label: 'Acceleration', unit: 'm/s²' })),
  },
  compute: (i) => {
    const out: Record<
      'force' | 'b' | 'gauss' | 'perMeter' | 'radius' | 'period' | 'accel',
      number | null
    > & { kind: string | null } = {
      force: null,
      b: null,
      gauss: null,
      perMeter: null,
      kind: null,
      radius: null,
      period: null,
      accel: null,
    };
    const s = clean(Math.sin(radians(i.angle)));
    const I = i.mode === 'charge' ? 0 : need(i.current, 'current', 'the current');
    const B =
      i.mode === 'charge' || i.mode === 'wire' ? need(i.field, 'field', 'the magnetic field') : 0;
    const L = () => need(i.length, 'length', 'the length') / 100;
    const d = () => need(i.distance, 'distance', 'the distance') / 100;
    let b: number | null = null;
    switch (i.mode) {
      case 'charge': {
        const v = need(i.speed, 'speed', 'the speed') * 1000;
        let q: number;
        let m: number | null;
        if (i.particle === 'custom') {
          q = Math.abs(need(i.charge, 'charge', 'the charge')) * 1e-6;
          m = i.mass === null ? null : i.mass / 1000;
        } else {
          q = Math.abs(PARTICLES[i.particle][0]) * QE;
          m = PARTICLES[i.particle][1];
        }
        out.force = q * v * B * s;
        if (m !== null) {
          out.accel = out.force / m;
          if (q * B > 0) {
            out.radius = (m * v * s) / (q * B);
            out.period = (2 * Math.PI * m) / (q * B);
          }
        }
        break;
      }
      case 'wire':
        out.perMeter = I * B * s;
        out.force = out.perMeter * L();
        break;
      case 'around':
        b = (MU0 * I) / (2 * Math.PI * d());
        break;
      case 'pair':
        out.perMeter =
          (MU0 * I * need(i.current2, 'current2', 'the second current')) / (2 * Math.PI * d());
        out.kind = i.sameWay ? 'Attraction' : 'Repulsion';
        break;
      case 'loop':
        b = (MU0 * i.turns * I) / (2 * d());
        break;
      case 'solenoid':
        b = (MU0 * i.core * i.turns * I) / L();
        break;
    }
    if (b !== null) {
      out.b = b;
      out.gauss = b * 1e4;
    }
    return out;
  },
  examples: [
    {
      title: 'Proton crossing a 0.5 T field',
      inputs: { speed: 2000, field: 0.5 },
      outputs: { radius: 0.0417587397 },
      tolerance: 1e-8,
    },
    {
      title: 'Force on that proton',
      inputs: { speed: 2000, field: 0.5 },
      outputs: { force: 1.60217663e-13 },
      tolerance: 1e-19,
    },
    {
      title: 'Electron at an angle',
      inputs: { particle: 'electron', speed: 5000, field: 0.01, angle: 30 },
      outputs: { radius: 0.00142140753 },
      tolerance: 1e-8,
    },
    {
      title: 'Custom charged bead',
      inputs: { particle: 'custom', charge: 10, mass: 2, speed: 0.1, field: 2 },
      outputs: { force: 0.002, accel: 1, radius: 10000 },
    },
    {
      title: 'Wire in a motor field',
      inputs: { mode: 'wire', current: 5, field: 0.8, length: 20 },
      outputs: { force: 0.8 },
    },
    {
      title: 'Field near a household wire',
      inputs: { mode: 'around', current: 10, distance: 5 },
      outputs: { b: 4e-5 },
      tolerance: 1e-11,
    },
    {
      title: 'Two parallel wires',
      inputs: { mode: 'pair', current: 1, current2: 1, distance: 100 },
      outputs: { perMeter: 2e-7, kind: 'Attraction' },
      tolerance: 1e-13,
    },
    {
      title: 'Center of a coil',
      inputs: { mode: 'loop', current: 2, distance: 10, turns: 50 },
      outputs: { b: 0.000628318531 },
      tolerance: 1e-10,
    },
    {
      title: 'Air-core solenoid',
      inputs: { mode: 'solenoid', current: 3, length: 25, turns: 500 },
      outputs: { b: 0.00753982237 },
      tolerance: 1e-9,
    },
  ],
});
