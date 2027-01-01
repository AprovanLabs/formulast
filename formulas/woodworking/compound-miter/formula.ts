import { defineFormula, degrees, f, radians } from 'formulast';
import { angleOut, need } from '../_shared/shop-units';

const deg = (x: number) => `${Number(x.toFixed(2))}°`;

export default defineFormula({
  title: 'Compound miter',
  summary:
    'Finds the miter and bevel settings for cutting splayed box sides or crown molding laid flat on the saw.',
  about:
    'The splay angle is measured from vertical: an upright side has 0° splay and a board lying flat has 90°. For crown molding this is the spring angle between the back of the molding and the wall, which is 38° for 52/38 crown. Both settings are measured from a square cut and assume the piece lies flat on the saw table with both sides leaning equally. The corner angle is the angle between the two sides seen from above, so a square corner is 90° and an octagon 135°. Inside and outside corners of the same size use the same settings, mirrored. Test on scrap before cutting good stock.',
  tags: [
    'compound miter',
    'compound mitre',
    'crown molding',
    'splayed sides',
    'bevel angle',
    'spring angle',
    'miter saw settings',
    'what angle to cut crown molding',
  ],
  equation:
    'a = (180° − corner) ÷ 2 = 180° ÷ sides\ns = splay from vertical\nmiter = arctan(sin s × tan a)\nbevel = arcsin(cos s × sin a)\nangle between faces = 180° − 2 × bevel',
  sources: [
    {
      title: 'D. B. Doman, derivation of the compound miter formulae (isobevel.com)',
      url: 'https://isobevel.com/compound_sliderules.htm',
    },
    {
      title: 'DeWalt DWS779/DWS780 instruction manual, cutting crown moulding',
      url: 'https://assets.dewalt.de/GLOBALBOM/QS/DWS780/11/Instruction_Manual/EN/DWS779-TYP10-DWS780-TYP11_GB_XE.pdf',
    },
  ],
  inputs: {
    profile: f.choice({
      label: 'Splay',
      options: {
        crown38: '52/38 crown (38° from the wall)',
        crown45: '45/45 crown (45° from the wall)',
        custom: 'Custom splay angle',
      },
      default: 'crown38',
    }),
    splay: f.optional(
      f.number({
        label: 'Splay angle',
        unit: '°',
        min: 0,
        max: 90,
        when: { profile: 'custom' },
        help: 'How far the side leans. By default 0° is upright and 90° is flat.',
      }),
    ),
    measuredFrom: f.choice({
      label: 'Splay angle is measured from',
      options: { vertical: 'Vertical (the wall)', horizontal: 'Horizontal (the base or ceiling)' },
      default: 'vertical',
      when: { profile: 'custom' },
    }),
    layout: f.choice({
      label: 'Describe the corner by',
      options: { angle: 'Corner angle', sides: 'Number of sides' },
      default: 'angle',
    }),
    corner: f.number({
      label: 'Corner angle',
      unit: '°',
      min: 20,
      max: 179,
      default: 90,
      when: { layout: 'angle' },
      help: 'Angle between the two sides seen from above. A square corner is 90°.',
    }),
    sides: f.integer({
      label: 'Number of sides',
      min: 3,
      max: 48,
      default: 4,
      when: { layout: 'sides' },
      help: 'For a closed shape with equal sides.',
    }),
  },
  outputs: {
    miter: angleOut('Miter setting', 'Turn of the saw table from a square cut.'),
    bevel: angleOut('Bevel setting', 'Tilt of the blade from upright.'),
    splayUsed: f.text({ label: 'Splay used' }),
    cornerUsed: angleOut('Corner angle used'),
    faceAngle: angleOut(
      'Angle between the two faces',
      'Measured square to the joint line, for checking with a bevel gauge.',
    ),
    nested: angleOut(
      'Miter if cut in position',
      'For crown held against the fence at its installed angle, with no bevel.',
    ),
  },
  compute: ({ profile, splay, measuredFrom, layout, corner, sides }) => {
    let s = profile === 'crown38' ? 38 : 45;
    if (profile === 'custom') {
      const given = need(splay, 'splay', 'splay angle');
      s = measuredFrom === 'vertical' ? given : 90 - given;
    }
    const a = layout === 'sides' ? 180 / sides : (180 - corner) / 2;
    const [ra, rs] = [radians(a), radians(s)];
    const clean = (x: number) => (Math.abs(x) < 1e-10 ? 0 : x);
    const bevel = clean(degrees(Math.asin(Math.cos(rs) * Math.sin(ra))));
    return {
      miter: clean(degrees(Math.atan(Math.sin(rs) * Math.tan(ra)))),
      bevel,
      splayUsed: `${deg(s)} from vertical (${deg(90 - s)} from horizontal)`,
      cornerUsed: 180 - 2 * a,
      faceAngle: 180 - 2 * bevel,
      nested: a,
    };
  },
  examples: [
    {
      title: '52/38 crown on a square corner',
      inputs: {},
      outputs: { miter: 31.6, bevel: 33.9, splayUsed: '38° from vertical (52° from horizontal)' },
      tolerance: 0.05,
    },
    {
      title: '45/45 crown on a square corner',
      inputs: { profile: 'crown45' },
      outputs: { miter: 35.26, bevel: 30 },
      tolerance: 0.01,
    },
    {
      title: '52/38 crown on a 135° bay corner',
      inputs: { corner: 135 },
      outputs: { miter: 14.306377, bevel: 17.551244, faceAngle: 144.897512 },
      tolerance: 0.0001,
    },
    {
      title: 'Four-sided planter splayed 10°',
      inputs: { profile: 'custom', splay: 10, layout: 'sides', sides: 4 },
      outputs: { miter: 9.851076, bevel: 44.136029, faceAngle: 91.727941 },
      tolerance: 0.0001,
    },
    {
      title: 'Hexagonal hopper, slope from the base',
      inputs: {
        profile: 'custom',
        splay: 70,
        measuredFrom: 'horizontal',
        layout: 'sides',
        sides: 6,
      },
      outputs: { miter: 11.170229, bevel: 28.024321, faceAngle: 123.951359, cornerUsed: 120 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { profile: 'custom' }, message: 'splay angle' }],
});
