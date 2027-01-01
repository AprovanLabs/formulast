import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Mean aerodynamic chord',
  summary: 'Finds the mean chord of a tapered wing, where it lies, and the balance point along it.',
  about:
    'The mean aerodynamic chord stands in for a whole tapered wing when placing the center of gravity. Measure both chords and the sweep along the leading edge, taking the root chord at the aircraft centerline. The balance point is given behind the root leading edge, where it is easiest to mark. Any one length unit works throughout. This is the geometric chord of a straight-tapered wing; cranks, twist, and canards or flying wings need other treatment.',
  tags: [
    'mac',
    'center of gravity',
    'cg location',
    'tapered wing',
    'swept wing',
    'rc plane',
    'where should the cg be',
  ],
  equation:
    'λ = tip chord ÷ root chord\nMAC = ⅔ × root × (1 + λ + λ²) ÷ (1 + λ)\ny = (span ÷ 6) × (1 + 2λ) ÷ (1 + λ)\nMAC leading edge = sweep × y ÷ (span ÷ 2)\nCG = MAC leading edge + share × MAC',
  sources: [
    {
      title:
        'D. Raymer, Aircraft Design: A Conceptual Approach (mean aerodynamic chord of a trapezoidal wing)',
    },
  ],
  inputs: {
    root: f.number({
      label: 'Root chord',
      min: 0.01,
      max: 1e5,
      help: 'At the centerline. Use one length unit for every measurement.',
    }),
    tip: f.number({ label: 'Tip chord', min: 0, max: 1e5 }),
    span: f.number({ label: 'Wingspan', min: 0.01, max: 1e6, help: 'Tip to tip.' }),
    sweep: f.number({
      label: 'Leading edge sweep distance',
      min: -1e5,
      max: 1e5,
      default: 0,
      help: 'How far the tip leading edge sits behind the root leading edge.',
    }),
    share: f.percent({ label: 'Balance point along the MAC', min: 0, max: 100, default: 25 }),
  },
  outputs: {
    mac: f.number({ label: 'Mean aerodynamic chord', decimals: 2 }),
    cg: f.number({ label: 'Balance point behind root leading edge', decimals: 2 }),
    station: f.number({ label: 'MAC distance out from centerline', decimals: 2 }),
    leadingEdge: f.number({ label: 'MAC leading edge behind root', decimals: 2 }),
    area: f.number({ label: 'Wing area', decimals: 1, help: 'In square units of your lengths.' }),
    aspect: f.number({ label: 'Aspect ratio', decimals: 2 }),
    taper: f.number({ label: 'Taper ratio', decimals: 3 }),
  },
  compute: ({ root, tip, span, sweep, share }) => {
    const taper = tip / root;
    const mac = ((2 / 3) * root * (1 + taper + taper * taper)) / (1 + taper);
    const station = ((span / 6) * (1 + 2 * taper)) / (1 + taper);
    const leadingEdge = (sweep * station) / (span / 2);
    const area = ((root + tip) / 2) * span;
    return {
      mac,
      cg: leadingEdge + (share / 100) * mac,
      station,
      leadingEdge,
      area,
      aspect: (span * span) / area,
      taper,
    };
  },
  examples: [
    {
      title: 'Swept model wing in millimeters',
      inputs: { root: 300, tip: 150, span: 1400, sweep: 120 },
      outputs: {
        mac: 233.3333333,
        station: 311.1111112,
        leadingEdge: 53.33333335,
        cg: 111.6666667,
        area: 315000,
      },
      tolerance: 0.001,
    },
    {
      title: 'Rectangular wing',
      inputs: { root: 10, tip: 10, span: 60, share: 30 },
      outputs: { mac: 10, cg: 3, station: 15, area: 600, aspect: 6 },
    },
    {
      title: 'Delta wing',
      inputs: { root: 30, tip: 0, span: 30, sweep: 30 },
      outputs: { mac: 20, station: 5, leadingEdge: 10, cg: 15, aspect: 2 },
    },
  ],
});
