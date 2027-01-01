import { check, defineFormula, f, radians } from 'formulast';
import {
  inUs,
  M_PER_FT,
  M_PER_IN,
  shapeChoice,
  shapeOf,
  unitChoice,
} from '../_shared/media-expansion';

const ANGLES = { mixed: 30, cinema: 40, immersive: 62 };

export default defineFormula({
  title: 'TV viewing distance',
  summary: 'Finds how far to sit from a TV, or what size TV suits your seat, for a viewing angle.',
  about:
    'The viewing angle is how much of your horizontal field of view the screen fills. RTINGS suggests 30° for mixed use, citing SMPTE, 40° for a more cinematic feel, and 62° as the upper limit. The result is plain geometry for a viewer centered in front of a flat screen, measured from the eyes to the screen surface. Screen width and height cover the picture only, without bezels. Screen diagonals are in inches in both unit systems, as TVs are usually sold.',
  tags: [
    'tv size',
    'seating distance',
    'viewing angle',
    'field of view',
    'home theater',
    'screen size',
    'television',
    'how far to sit from tv',
    'what size tv do i need',
  ],
  equation:
    'width = diagonal × w ÷ √(w² + h²)\ndistance = (width ÷ 2) ÷ tan(angle ÷ 2)\nwidth = 2 × distance × tan(angle ÷ 2)',
  sources: [
    {
      title: 'RTINGS, TV Size to Distance Calculator (and the Science Behind It)',
      url: 'https://www.rtings.com/tv/reviews/by-size/size-to-distance-relationship',
    },
  ],
  inputs: {
    find: f.choice({
      label: 'Find',
      options: { distance: 'Distance for a screen size', size: 'Screen size for a distance' },
      default: 'distance',
    }),
    units: unitChoice(),
    diagonal: f.optional(
      f.number({
        label: 'Screen diagonal',
        unit: 'in',
        min: 5,
        max: 500,
        when: { find: 'distance' },
      }),
    ),
    distance: f.optional(
      f.number({
        label: 'Seating distance',
        unit: 'm',
        min: 0.2,
        max: 50,
        when: { find: 'size' },
        follows: inUs('ft', { min: 0.5, max: 160 }),
      }),
    ),
    view: f.choice({
      label: 'Viewing angle',
      options: {
        mixed: '30° mixed use',
        cinema: '40° cinema',
        immersive: '62° maximum immersion',
        custom: 'Custom angle',
      },
      default: 'mixed',
    }),
    customAngle: f.optional(
      f.number({
        label: 'Custom viewing angle',
        unit: '°',
        min: 5,
        max: 120,
        when: { view: 'custom' },
      }),
    ),
    shape: shapeChoice(),
  },
  headline: { find: { size: 'diagonalOut' } },
  outputs: {
    distanceOut: f.number({
      label: 'Seating distance',
      unit: 'm',
      decimals: 2,
      follows: inUs('ft'),
    }),
    diagonalOut: f.number({ label: 'Screen diagonal', unit: 'in', decimals: 1 }),
    angle: f.number({ label: 'Horizontal viewing angle', unit: '°' }),
    width: f.number({ label: 'Screen width', unit: 'cm', decimals: 1, follows: inUs('in') }),
    height: f.number({ label: 'Screen height', unit: 'cm', decimals: 1, follows: inUs('in') }),
    range: f.table({
      label: 'By viewing angle',
      columns: {
        at: f.number({ label: 'Angle', unit: '°' }),
        seat: f.number({ label: 'Distance', unit: 'm', decimals: 2, follows: inUs('ft') }),
        size: f.number({ label: 'Diagonal', unit: 'in', decimals: 1 }),
      },
    }),
  },
  compute: (i) => {
    const angle = i.view === 'custom' ? i.customAngle : ANGLES[i.view];
    check(angle !== null, 'Enter a custom viewing angle.', 'customAngle');
    const us = i.units === 'us';
    const far = us ? M_PER_FT : 1;
    const near = us ? M_PER_IN : 0.01;
    const k = shapeOf(i.shape);
    const half = (a: number) => 2 * Math.tan(radians(a / 2));
    // Meters throughout.
    let diag: number;
    let seat: number;
    if (i.find === 'distance') {
      check(i.diagonal !== null, 'Enter the screen diagonal.', 'diagonal');
      diag = i.diagonal * M_PER_IN;
      seat = (diag * k.w) / half(angle);
    } else {
      check(i.distance !== null, 'Enter the seating distance.', 'distance');
      seat = i.distance * far;
      diag = (seat * half(angle)) / k.w;
    }
    return {
      distanceOut: seat / far,
      diagonalOut: diag / M_PER_IN,
      angle,
      width: (diag * k.w) / near,
      height: (diag * k.h) / near,
      range: Object.values(ANGLES).map((at) =>
        i.find === 'distance'
          ? { at, seat: (diag * k.w) / half(at) / far, size: diag / M_PER_IN }
          : { at, seat: seat / far, size: (seat * half(at)) / k.w / M_PER_IN },
      ),
    };
  },
  examples: [
    {
      title: '65-inch TV for mixed use',
      inputs: { diagonal: 65 },
      outputs: { distanceOut: 2.685157, width: 143.897121, height: 80.942131 },
    },
    {
      title: '55-inch TV for movies, in feet',
      inputs: { units: 'us', diagonal: 55, view: 'cinema' },
      outputs: { distanceOut: 5.487703, width: 47.936655, height: 26.964368 },
    },
    {
      title: 'TV size for a sofa 2.5 m away',
      inputs: { find: 'size', distance: 2.5, view: 'cinema' },
      outputs: { diagonalOut: 82.20479, angle: 40 },
    },
    {
      title: 'Ultrawide screen at a custom angle',
      inputs: {
        find: 'size',
        units: 'us',
        distance: 3,
        view: 'custom',
        customAngle: 50,
        shape: 'ultrawide',
      },
      outputs: { diagonalOut: 36.439611, angle: 50 },
    },
  ],
  refusals: [
    { inputs: {}, message: 'screen diagonal' },
    { inputs: { find: 'size' }, message: 'seating distance' },
  ],
});
