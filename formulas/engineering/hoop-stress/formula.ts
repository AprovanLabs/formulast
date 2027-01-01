import { check, defineFormula, f } from 'formulast';
import { maybe, num, opt, out } from '../_shared/fields';

export default defineFormula({
  title: 'Hoop stress',
  summary: 'Finds wall stresses in a thin-walled pressure vessel or pipe under internal pressure.',
  about:
    'Membrane stresses in a cylindrical or spherical shell away from ends, nozzles, and supports. Stresses use the inside radius, the usual textbook choice; Barlow’s formula for pipe uses the outside radius and reads higher. The thin-wall model holds while the radius is at least ten times the wall thickness. Joint efficiency and corrosion allowance apply only to the required thickness and the allowable pressure. External pressure can buckle a shell and needs a different check.',
  tags: [
    'hoop stress',
    'pressure vessel',
    'thin wall',
    'barlow formula',
    'pipe wall thickness',
    'circumferential stress',
    'longitudinal stress',
    'structural',
    'how thick should a pipe wall be',
  ],
  equation:
    'cylinder: σ hoop = p r ÷ t, σ axial = p r ÷ 2t\nsphere: σ = p r ÷ 2t\nBarlow: σ = p D ÷ 2t\nt required = p r ÷ (k × S × E) + corrosion allowance, k = 1 for cylinders and 2 for spheres',
  sources: [{ title: 'Hibbeler, Mechanics of Materials, chapter on thin-walled pressure vessels' }],
  caution:
    'A first estimate only. Pressure vessels and piping must be designed to the governing code, such as ASME BPVC or B31, and checked by a qualified engineer.',
  inputs: {
    shape: f.choice({
      label: 'Shape',
      options: {
        cylinder: 'Cylinder or pipe, closed ends',
        open: 'Pipe with no axial load',
        sphere: 'Sphere',
      },
      default: 'cylinder',
    }),
    pressure: num('Internal gauge pressure', 'MPa', 0.0001, 1000, { help: '1 MPa = 10 bar.' }),
    diameter: num('Inside diameter', 'mm', 1, 1e5),
    wall: num('Wall thickness', 'mm', 0.01, 1e4),
    allowable: opt('Allowable stress', 'MPa', 0.1, 5000, {
      help: 'Optional. Adds the required thickness and allowable pressure.',
    }),
    joint: num('Joint efficiency', '', 0.3, 1, { default: 1, step: 0.05, advanced: true }),
    corrosion: num('Corrosion allowance', 'mm', 0, 100, { default: 0, advanced: true }),
  },
  outputs: {
    hoop: out('Hoop stress', 'MPa', {
      follows: { shape: { sphere: { label: 'Membrane stress' } } },
    }),
    axial: maybe('Axial stress', 'MPa'),
    vonMises: out('Von Mises stress', 'MPa'),
    barlow: maybe('Barlow stress (outside diameter)', 'MPa'),
    ratio: out('Radius to thickness ratio', '', { decimals: 1 }),
    required: maybe('Required thickness', 'mm', { decimals: 2 }),
    limit: maybe('Allowable pressure', 'MPa'),
    warning: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ shape, pressure, diameter, wall, allowable, joint, corrosion }) => {
    check(
      corrosion < wall,
      'The corrosion allowance must be less than the wall thickness.',
      'corrosion',
    );
    const r = diameter / 2;
    const k = shape === 'sphere' ? 2 : 1;
    const hoop = (pressure * r) / (k * wall);
    const other = shape === 'cylinder' ? hoop / 2 : shape === 'open' ? 0 : hoop;
    const s = allowable === null ? null : allowable * joint;
    const ratio = r / wall;
    return {
      hoop,
      axial: shape === 'sphere' ? null : other,
      vonMises: Math.sqrt(hoop * hoop - hoop * other + other * other),
      barlow: shape === 'sphere' ? null : (pressure * (diameter + 2 * wall)) / (2 * wall),
      ratio,
      required: s === null ? null : (pressure * r) / (k * s) + corrosion,
      limit: s === null ? null : (k * s * (wall - corrosion)) / r,
      warning:
        ratio < 10
          ? 'The radius is under ten times the thickness. Use thick-wall (Lamé) equations for this vessel.'
          : null,
    };
  },
  examples: [
    {
      title: 'Air receiver at 1 MPa',
      inputs: { pressure: 1, diameter: 1000, wall: 8, allowable: 138, joint: 0.85, corrosion: 1.5 },
      outputs: {
        hoop: 62.5,
        axial: 31.25,
        vonMises: 54.1265877,
        required: 5.7625746,
        limit: 1.5249,
      },
    },
    {
      title: 'Spherical tank',
      inputs: { shape: 'sphere', pressure: 1.5, diameter: 4000, wall: 20, allowable: 120 },
      outputs: { hoop: 75, vonMises: 75, required: 12.5, limit: 2.4 },
    },
    {
      title: 'Water main with no axial load',
      inputs: { shape: 'open', pressure: 0.8, diameter: 300, wall: 6 },
      outputs: { hoop: 20, axial: 0, vonMises: 20, barlow: 20.8 },
    },
  ],
});
