import { check, defineFormula, degrees, f, formatNumber } from 'formulast';
import {
  angleOut,
  maybe,
  maybeOut,
  sized,
  sizedOut,
  tape,
  tapeOut,
  unitsInput,
} from '../_shared/shop-units';

export default defineFormula({
  title: 'Taper cut',
  summary:
    'Finds the angle, the amount to remove, and the jig offset for cutting a tapered leg or board.',
  about:
    'A straight taper is a long right triangle. With one tapered face in each direction, as on a leg cut on its two inside faces, that face takes the whole reduction; with opposite faces tapered, each takes half. The offset over the full piece is how far one end sits out of line with the other when the cut runs parallel to the blade. For a hinged taper jig, give the distance from the hinge to where you measure the opening. When an already tapered face rides against the jig, double the setting for the opposite cut.',
  tags: [
    'taper cut',
    'taper jig',
    'tapered legs',
    'table leg taper',
    'taper angle',
    'taper per foot',
    'how to set a taper jig',
  ],
  equation:
    'removed per face = (wide − narrow) ÷ faces\ntaper length = length − straight section\nangle = arctan(removed ÷ taper length)\noffset at distance d = removed × d ÷ taper length',
  sources: [
    {
      title: 'Infinity Cutting Tools, Table saw taper jig: how to cut tapers and table legs',
      url: 'https://infinitytools.com/blogs/learn/tapering-on-the-table-saw-has-never-been-easier',
    },
  ],
  inputs: {
    units: unitsInput(),
    length: sized('Full length of the piece', [1, 240], [25, 6000]),
    wide: sized('Width at the wide end', [0.25, 48], [5, 1200]),
    narrow: sized('Width at the narrow end', [0, 48], [0, 1200]),
    straight: sized('Straight section at the wide end', [0, 240, 0], [0, 6000, 0], {
      help: 'Length left untapered, such as where an apron joins a leg.',
    }),
    faces: f.choice({
      label: 'Tapered faces',
      options: {
        one: 'One face each way (one or two adjacent faces)',
        two: 'Opposite faces (two opposite or all four)',
      },
      default: 'one',
    }),
    jig: maybe('Jig length from hinge', [1, 240], [25, 6000], {
      help: 'Optional. Distance from the jig’s hinge to where you measure its opening.',
    }),
  },
  outputs: {
    angle: angleOut('Taper angle of each face'),
    removed: sizedOut('Removed from each face'),
    removedFraction: tapeOut('Removed'),
    taperLength: sizedOut('Length of the taper'),
    fullOffset: sizedOut('Offset over the full length'),
    jigOffset: maybeOut('Jig opening'),
    jigDouble: maybeOut('Jig opening against a tapered face', {
      help: 'Doubled setting for the opposite cut on a simple jig.',
    }),
    rate: sizedOut('Taper rate per face', { in: ['in/ft', 'mm/m'] }),
    ratio: f.text({ label: 'Slope of each face' }),
    included: f.optional(angleOut('Included angle between faces')),
  },
  compute: ({ units, length, wide, narrow, straight, faces, jig }) => {
    check(narrow < wide, 'The narrow end must be smaller than the wide end.', 'narrow');
    check(straight < length, 'The straight section must be shorter than the piece.', 'straight');
    const both = faces === 'two';
    const removed = (wide - narrow) / (both ? 2 : 1);
    const taperLength = length - straight;
    const slope = removed / taperLength;
    const angle = degrees(Math.atan(slope));
    return {
      angle,
      removed,
      removedFraction: tape(units, removed),
      taperLength,
      fullOffset: slope * length,
      jigOffset: jig === null ? null : slope * jig,
      jigDouble: jig !== null && both ? 2 * slope * jig : null,
      rate: slope * (units === 'imperial' ? 12 : 1000),
      ratio: `1:${formatNumber(1 / slope, { decimals: 1 })}`,
      included: both ? 2 * angle : null,
    };
  },
  examples: [
    {
      title: 'Table leg tapered on two inside faces',
      inputs: { length: 29, wide: 1.75, narrow: 1, straight: 5, jig: 30 },
      outputs: {
        angle: 1.789911,
        removed: 0.75,
        taperLength: 24,
        fullOffset: 0.90625,
        rate: 0.375,
        jigOffset: 0.9375,
      },
      tolerance: 1e-5,
    },
    {
      title: 'Published example: 3/4 in over 24 in',
      inputs: { length: 24, wide: 1.75, narrow: 1 },
      outputs: { angle: 1.8, rate: 0.375 },
      tolerance: 0.02,
    },
    {
      title: 'Four-sided taper',
      inputs: { length: 28, wide: 2.5, narrow: 1.5, faces: 'two', jig: 30 },
      outputs: {
        angle: 1.02303,
        removed: 0.5,
        taperLength: 28,
        fullOffset: 0.5,
        rate: 0.214286,
        jigOffset: 0.535714,
        included: 2.04606,
        jigDouble: 1.071429,
      },
      tolerance: 1e-5,
    },
    {
      title: 'Metric leg',
      inputs: { units: 'metric', length: 720, wide: 50, narrow: 30, straight: 120 },
      outputs: {
        angle: 1.909152,
        removed: 20,
        taperLength: 600,
        fullOffset: 24,
        rate: 33.333333,
        ratio: '1:30.0',
      },
      tolerance: 1e-5,
    },
  ],
  refusals: [
    { inputs: { length: 28, wide: 1.5, narrow: 2 }, message: 'smaller' },
    { inputs: { length: 28, wide: 2, narrow: 1, straight: 28 }, message: 'shorter' },
  ],
});
