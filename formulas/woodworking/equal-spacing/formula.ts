import { check, defineFormula, f } from 'formulast';
import {
  maybeOut,
  need,
  sized,
  sizedOut,
  tape,
  tapeOut,
  unitsInput,
  up,
} from '../_shared/shop-units';

const MAX = 200;

export default defineFormula({
  title: 'Equal spacing',
  summary:
    'Works out even gaps and mark positions for balusters, slats, pickets, or shelf pin holes along a run.',
  about:
    'Give the clear length of the run and either how many pieces to fit or the widest gap you will accept, in which case the fewest pieces that keep every gap within that limit are used. For turned balusters, enter the width at the narrowest point. For shelf pins or other holes, set the piece width to 0 and read the center marks. All marks are measured from the same end of the run, so errors don’t add up. Measure a sloped stair run horizontally. The gap check compares only the clear gap with the 4 in (about 100 mm) sphere test common for guards.',
  tags: [
    'equal spacing',
    'baluster spacing',
    'spindle spacing',
    'slat spacing',
    'picket spacing',
    'shelf pin spacing',
    'even spacing',
    'how many balusters do i need',
  ],
  equation:
    'gap = (L − n × w) ÷ g\ng = n + 1 with full end gaps, n with half end gaps, n − 1 with pieces at both ends\ncenter spacing = w + gap',
  sources: [
    {
      title: 'Stairbuilders and Manufacturers Association, visual guide to the 2018 IRC, R312.1.3',
      url: 'https://www.parkcountyco.gov/DocumentCenter/View/8722/2018-International-Resdential-Code-Stairs',
    },
  ],
  caution:
    'Guards and railings must meet local code. US residential codes generally bar a 4 in sphere from passing between balusters, and many other places use 100 mm. Check the limit and strength rules where you build.',
  inputs: {
    units: unitsInput(),
    length: sized('Clear length of the run', [1, 2400], [25, 60000], {
      help: 'Between posts or between the ends of the space to fill.',
    }),
    width: sized('Width of each piece', [0, 48, 1.5], [0, 1200, 40], {
      help: 'Use 0 for holes or marks.',
    }),
    by: f.choice({
      label: 'Space by',
      options: { gap: 'Widest gap allowed', count: 'Number of pieces' },
      default: 'gap',
    }),
    maxGap: sized('Widest gap allowed', [0.1, 1200, 3.875], [2, 30000, 98], {
      when: { by: 'gap' },
      help: 'The default leaves a little margin under the 4 in (100 mm) guard limit.',
    }),
    count: f.optional(
      f.integer({ label: 'Number of pieces', min: 1, max: MAX, when: { by: 'count' } }),
    ),
    ends: f.choice({
      label: 'At each end',
      options: {
        full: 'A full gap',
        half: 'Half a gap',
        flush: 'A piece, with no gap',
      },
      default: 'full',
    }),
  },
  outputs: {
    pieces: f.integer({ label: 'Pieces' }),
    gap: sizedOut('Clear gap'),
    gapFraction: tapeOut('Clear gap'),
    endGap: maybeOut('Gap at each end'),
    pitch: maybeOut('Center to center'),
    guardCheck: f.optional(f.text({ label: 'Guard gap check' })),
    marks: f.table({
      label: 'Mark positions from one end',
      columns: {
        piece: f.integer({ label: 'Piece' }),
        start: maybeOut('Near edge'),
        startFraction: f.optional(f.text({ label: 'Near edge (in)' })),
        center: sizedOut('Center'),
        centerFraction: f.optional(f.text({ label: 'Center (in)' })),
      },
    }),
  },
  headline: { by: { count: 'gap' } },
  compute: ({ units, length, width, by, maxGap, count, ends }) => {
    const extra = ends === 'full' ? 1 : ends === 'half' ? 0 : -1;
    const least = ends === 'flush' ? 2 : 1;
    const n =
      by === 'count'
        ? need(count, 'count', 'number of pieces')
        : Math.max(least, up((length - extra * maxGap) / (width + maxGap)));
    check(n >= least, 'Use at least 2 pieces when both ends have a piece.', 'count');
    check(
      n <= MAX,
      `That takes more than ${MAX} pieces. Shorten the run or widen the gap.`,
      'maxGap',
    );
    const gap = Math.max(0, (length - n * width) / (n + extra));
    check(n * width <= length + 1e-9, 'That many pieces don’t fit in the run.', 'count');
    const endGap = ends === 'full' ? gap : ends === 'half' ? gap / 2 : 0;
    const pitch = width + gap;
    const limit = units === 'imperial' ? 4 : 100;
    const shown = units === 'imperial' ? '4 in' : '100 mm';
    return {
      pieces: n,
      gap,
      gapFraction: tape(units, gap),
      endGap: ends === 'half' ? endGap : null,
      pitch: n > 1 ? pitch : null,
      guardCheck:
        width === 0
          ? null
          : gap < limit - 1e-9
            ? `Under ${shown}`
            : `${shown} or more, too wide for most guards`,
      marks: Array.from({ length: n }, (_, j) => {
        const start = endGap + j * pitch;
        const center = start + width / 2;
        return {
          piece: j + 1,
          start: width ? start : null,
          startFraction: width ? tape(units, start) : null,
          center,
          centerFraction: tape(units, center),
        };
      }),
    };
  },
  refusals: [
    { inputs: { length: 10, by: 'count', count: 10 }, message: 'fit' },
    { inputs: { length: 60, by: 'count' }, message: 'number of pieces' },
  ],
  examples: [
    {
      title: 'Balusters on a 6 ft railing',
      inputs: { length: 72 },
      outputs: { pieces: 13, gap: 3.75, pitch: 5.25, guardCheck: 'Under 4 in' },
      tolerance: 1e-5,
    },
    {
      title: 'Five slats on a bench',
      inputs: { length: 20, width: 2.5, by: 'count', count: 5 },
      outputs: {
        pieces: 5,
        gap: 1.25,
        pitch: 3.75,
        marks: [
          { center: 2.5 },
          { center: 6.25 },
          { center: 10 },
          { center: 13.75 },
          { center: 17.5 },
        ],
      },
      tolerance: 1e-5,
    },
    {
      title: 'Shelf pin holes with half gaps',
      inputs: { units: 'metric', length: 600, width: 0, by: 'count', count: 6, ends: 'half' },
      outputs: {
        pieces: 6,
        gap: 100,
        pitch: 100,
        marks: [
          { center: 50 },
          { center: 150 },
          { center: 250 },
          { center: 350 },
          { center: 450 },
          { center: 550 },
        ],
        endGap: 50,
        guardCheck: null,
      },
      tolerance: 1e-5,
    },
    {
      title: 'Metric balustrade',
      inputs: { units: 'metric', length: 1500 },
      outputs: { pieces: 11, gap: 88.333333, pitch: 128.333333 },
      tolerance: 1e-5,
    },
    {
      title: 'Slatted top, flush at both ends',
      inputs: { length: 48, width: 3.5, maxGap: 0.5, ends: 'flush' },
      outputs: { pieces: 13, gap: 0.208333, pitch: 3.708333 },
      tolerance: 1e-5,
    },
  ],
});
