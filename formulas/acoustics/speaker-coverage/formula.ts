import { check, defineFormula, f, radians } from 'formulast';
import { scale, sized, sizedOut, unitsInput, up } from '../_shared/units';

const ceiling = { layout: 'ceiling' };
const flown = { layout: 'flown' };
const SPREAD = { edge: 1, overlap: Math.SQRT1_2, full: 0.5 };

export default defineFormula({
  title: 'Speaker coverage',
  summary: 'Works out the area a speaker covers and how to space ceiling or flown speakers.',
  about:
    'Coverage is the width between the points where level is 6 dB down. For ceiling speakers, use the listening-plane angle if the maker gives one, since polar angles overstate coverage on a flat plane. Speakers sit on a square grid: edge to edge (one diameter apart) for background music, minimum overlap (diameter ÷ √2) for clear paging, or full overlap (half a diameter) for heavy speech use. Counts round up, and outer speakers sit half a spacing from the walls. For flown speakers, width and height are measured on a plane square to the aim axis at the throw distance, and the count places patterns edge to edge across the audience. These are geometric estimates that ignore reflections, obstructions, and how coverage narrows at high frequencies.',
  tags: [
    'speaker coverage',
    'ceiling speaker spacing',
    'dispersion angle',
    'distributed audio',
    '70v',
    'pa system',
    'throw distance',
    'live sound',
    'how far apart ceiling speakers',
  ],
  equation:
    'width = 2 × d × tan(θ ÷ 2)\nceiling: d = ceiling height − ear height\nspacing = width × 1 (edge), 0.707 (minimum overlap), or 0.5 (full)\ncount along a side = ceil(side ÷ spacing)',
  sources: [
    {
      title: 'JBL Professional, Control Contractor Ceiling Loudspeakers application guide',
      url: 'https://jblpro.com/en/site_elements/ceiling-speaker-application-guide',
    },
  ],
  inputs: {
    units: unitsInput(),
    layout: f.choice({
      label: 'Layout',
      options: { ceiling: 'Ceiling speakers', flown: 'Flown or forward-facing speakers' },
      default: 'ceiling',
    }),
    mount: sized('Ceiling or speaker height', 'long', [1.5, 50, 3], [5, 160, 10], {
      when: ceiling,
      help: 'From the floor to the speaker.',
    }),
    ear: sized('Listener ear height', 'long', [0, 10, 1.2], [0, 30, 4], {
      when: ceiling,
      help: 'About 1.2 m (4 ft) seated and 1.6 m (5.3 ft) standing.',
    }),
    angle: f.number({
      label: 'Coverage angle',
      unit: '°',
      min: 20,
      max: 160,
      default: 100,
      when: ceiling,
      help: 'The full included angle between the −6 dB points.',
    }),
    pattern: f.choice({
      label: 'Spacing pattern',
      options: {
        edge: 'Edge to edge',
        overlap: 'Minimum overlap',
        full: 'Full overlap (center to center)',
      },
      default: 'overlap',
      when: ceiling,
    }),
    roomLength: f.optional(sized('Room length', 'long', [1, 500], [3, 1600], { when: ceiling })),
    roomWidth: f.optional(sized('Room width', 'long', [1, 500], [3, 1600], { when: ceiling })),
    throw: f.optional(
      sized('Throw distance', 'long', [0.5, 500], [2, 1600], {
        when: flown,
        help: 'From the speaker to the listeners, along the aim axis.',
      }),
    ),
    horizontal: f.number({
      label: 'Horizontal coverage angle',
      unit: '°',
      min: 5,
      max: 160,
      default: 90,
      when: flown,
    }),
    vertical: f.number({
      label: 'Vertical coverage angle',
      unit: '°',
      min: 5,
      max: 160,
      default: 60,
      when: flown,
    }),
    audience: f.optional(
      sized('Audience width at that distance', 'long', [0.5, 1000], [2, 3000], {
        when: flown,
        help: 'Optional. Gives the number of speakers needed.',
      }),
    ),
  },
  outputs: {
    covered: sizedOut('Coverage width', 'long'),
    tall: f.optional(sizedOut('Coverage height', 'long')),
    spacing: f.optional(sizedOut('Greatest spacing for this pattern', 'long')),
    count: f.optional(f.integer({ label: 'Speakers needed' })),
    grid: f.optional(f.text({ label: 'Grid' })),
    alongLength: f.optional(sizedOut('Spacing along the length', 'long')),
    alongWidth: f.optional(sizedOut('Spacing along the width', 'long')),
    wallLength: f.optional(sizedOut('Offset from wall, along length', 'long')),
    wallWidth: f.optional(sizedOut('Offset from wall, along width', 'long')),
    area: f.optional(sizedOut('Area covered by one speaker', 'area', 1)),
    combined: f.optional(sizedOut('Combined width, edge to edge', 'long')),
    each: f.optional(sizedOut('Spacing between flown speakers', 'long')),
  },
  compute: (i) => {
    const s = scale(i.units);
    const none = {
      tall: null,
      spacing: null,
      grid: null,
      alongLength: null,
      alongWidth: null,
      wallLength: null,
      wallWidth: null,
      area: null,
      combined: null,
      each: null,
    };
    const across = (d: number, deg: number) => 2 * d * Math.tan(radians(deg / 2));
    if (i.layout === 'flown') {
      check(i.throw !== null, 'Enter the throw distance.', 'throw');
      const w = across(i.throw, i.horizontal);
      const tall = across(i.throw, i.vertical);
      if (i.audience === null) return { ...none, covered: w, tall, count: null };
      const n = up(i.audience / w);
      return {
        ...none,
        covered: w,
        tall,
        count: n,
        combined: n > 1 ? n * w : null,
        each: n > 1 ? w : null,
      };
    }
    check(i.roomLength !== null, 'Enter the room length.', 'roomLength');
    check(i.roomWidth !== null, 'Enter the room width.', 'roomWidth');
    check(i.mount > i.ear, 'The speaker must be higher than the listeners’ ears.', 'mount');
    const dia = across(i.mount - i.ear, i.angle);
    const spacing = dia * SPREAD[i.pattern];
    const nl = up(i.roomLength / spacing);
    const nw = up(i.roomWidth / spacing);
    const sl = i.roomLength / nl;
    const sw = i.roomWidth / nw;
    const m = s.si('long', dia);
    return {
      ...none,
      covered: dia,
      spacing,
      count: nl * nw,
      grid: `${nl} along the length × ${nw} along the width`,
      alongLength: sl,
      alongWidth: sw,
      wallLength: sl / 2,
      wallWidth: sw / 2,
      area: s.out('area', (Math.PI * m * m) / 4),
    };
  },
  examples: [
    {
      title: 'Office ceiling grid',
      inputs: {
        mount: 3,
        ear: 1.2,
        angle: 100,
        roomLength: 12,
        roomWidth: 8,
      },
      outputs: {
        covered: 4.290312933,
        spacing: 3.033709369,
        count: 12,
        alongLength: 3.0,
        alongWidth: 2.666666667,
        wallLength: 1.5,
        wallWidth: 1.333333333,
        area: 14.45665518,
      },
    },
    {
      title: 'Shop in feet, edge to edge',
      inputs: {
        units: 'us',
        mount: 12,
        ear: 5,
        angle: 90,
        pattern: 'edge',
        roomLength: 60,
        roomWidth: 40,
      },
      outputs: {
        covered: 14.0,
        spacing: 14.0,
        count: 15,
        alongLength: 12.0,
        alongWidth: 13.33333333,
        wallLength: 6.0,
        wallWidth: 6.666666667,
        area: 153.93804,
      },
    },
    {
      title: 'Meeting room, full overlap',
      inputs: {
        mount: 2.8,
        angle: 110,
        pattern: 'full',
        roomLength: 8,
        roomWidth: 5,
      },
      outputs: {
        covered: 4.570073622,
        spacing: 2.285036811,
        count: 12,
        alongLength: 2.0,
        alongWidth: 1.666666667,
        wallLength: 1.0,
        wallWidth: 0.8333333333,
        area: 16.4034906,
      },
    },
    {
      title: 'Flown PA over a wide audience',
      inputs: {
        layout: 'flown',
        throw: 15,
        horizontal: 60,
        vertical: 40,
        audience: 40,
      },
      outputs: {
        covered: 17.32050808,
        tall: 10.91910703,
        count: 3,
        combined: 51.96152423,
        each: 17.32050808,
      },
    },
    {
      title: 'One speaker in feet',
      inputs: {
        units: 'us',
        layout: 'flown',
        throw: 40,
        horizontal: 90,
        vertical: 60,
        audience: 60,
      },
      outputs: {
        covered: 80.0,
        tall: 46.18802154,
        count: 1,
        combined: null,
        each: null,
      },
    },
  ],
  refusals: [
    { inputs: { mount: 2, ear: 2.5, roomLength: 10, roomWidth: 8 }, message: 'higher' },
    { inputs: { roomWidth: 8 }, message: 'room length' },
    { inputs: { layout: 'flown' }, message: 'throw' },
  ],
});
