import { defineFormula, f } from 'formulast';
import {
  inUs,
  M_PER_FT,
  M_PER_IN,
  needTwo,
  shapeChoice,
  shapeOf,
  unitChoice,
} from '../_shared/media-expansion';

export default defineFormula({
  title: 'Projector throw',
  summary: 'Solves for projector distance, image size, or throw ratio from the other two.',
  about:
    'Throw ratio is the distance from the lens to the screen divided by the width of the image. Give any two of distance, image size, and throw ratio to find the third. Image size can be the diagonal, as screens are sold, or the width. For a zoom lens, run it once at each end of the listed throw range. Use the projector’s native aspect ratio. Ultra-short-throw models often measure distance from the body, so check the maker’s chart for those.',
  tags: [
    'throw ratio',
    'throw distance',
    'projector distance',
    'projection',
    'screen size',
    'home theater',
    'short throw',
    'how far back for a projector',
  ],
  equation:
    'throw ratio = distance ÷ image width\ndistance = throw ratio × image width\nimage width = distance ÷ throw ratio\nwidth = diagonal × w ÷ √(w² + h²)',
  sources: [
    {
      title: 'ProjectorCentral, Projector Throw Distance Calculator',
      url: 'https://www.projectorcentral.com/projection-calculator-pro.cfm',
    },
  ],
  inputs: {
    units: unitChoice(),
    distance: f.optional(
      f.number({
        label: 'Throw distance',
        unit: 'm',
        min: 0.05,
        max: 500,
        help: 'From the lens to the screen.',
        follows: inUs('ft', { min: 0.1, max: 1600 }),
      }),
    ),
    size: f.optional(
      f.number({
        label: 'Image size',
        unit: 'm',
        min: 0.1,
        max: 200,
        follows: inUs('ft', { min: 0.3, max: 650 }),
      }),
    ),
    ratio: f.optional(
      f.number({
        label: 'Throw ratio',
        min: 0.1,
        max: 20,
        help: 'Distance divided by image width. Enter 1.5 for 1.5:1.',
      }),
    ),
    measured: f.choice({
      label: 'Image size is the',
      options: { diagonal: 'Diagonal', width: 'Width' },
      default: 'diagonal',
    }),
    shape: shapeChoice(),
  },
  solve: { inputs: ['distance', 'size', 'ratio'], count: 2 },
  headline: 'solved',
  outputs: {
    solved: f.text({ label: 'Solved for' }),
    distanceOut: f.number({ label: 'Throw distance', unit: 'm', decimals: 2, follows: inUs('ft') }),
    diagonalOut: f.number({ label: 'Image diagonal', unit: 'm', decimals: 2, follows: inUs('ft') }),
    widthOut: f.number({ label: 'Image width', unit: 'm', decimals: 2, follows: inUs('ft') }),
    heightOut: f.number({ label: 'Image height', unit: 'm', decimals: 2, follows: inUs('ft') }),
    ratioOut: f.number({ label: 'Throw ratio', decimals: 2 }),
    diagonalInches: f.number({ label: 'Image diagonal in inches', unit: 'in', decimals: 1 }),
  },
  compute: ({ units, distance, size, ratio, measured, shape }) => {
    needTwo([distance, size, ratio], 'throw distance, image size, and throw ratio');
    const k = shapeOf(shape);
    const given = size === null ? null : measured === 'width' ? size : size * k.w;
    const width = given ?? distance! / ratio!;
    const dist = distance ?? ratio! * width;
    const diag = width / k.w;
    return {
      solved:
        distance === null
          ? 'distanceOut'
          : ratio === null
            ? 'ratioOut'
            : measured === 'width'
              ? 'widthOut'
              : 'diagonalOut',
      distanceOut: dist,
      diagonalOut: diag,
      widthOut: width,
      heightOut: diag * k.h,
      ratioOut: ratio ?? dist / width,
      diagonalInches: (diag * (units === 'us' ? M_PER_FT : 1)) / M_PER_IN,
    };
  },
  examples: [
    {
      title: 'Distance for a 2.5 m screen',
      inputs: { size: 2.5, ratio: 1.5 },
      outputs: {
        solved: 'distanceOut',
        distanceOut: 3.268408,
        widthOut: 2.178939,
        heightOut: 1.225653,
        diagonalInches: 98.425197,
      },
    },
    {
      title: 'Five-foot-wide image at 2.0',
      inputs: { units: 'us', size: 5, ratio: 2, measured: 'width' },
      outputs: { distanceOut: 10, heightOut: 2.8125, diagonalOut: 5.736737 },
    },
    {
      title: 'Image size from 4 m away',
      inputs: { distance: 4, ratio: 1.2, shape: 'wuxga' },
      outputs: { solved: 'diagonalOut', diagonalOut: 3.930825, widthOut: 3.333333 },
    },
    {
      title: 'Ratio needed for a room',
      inputs: { distance: 3, size: 2.4, measured: 'width', shape: 'scope' },
      outputs: { solved: 'ratioOut', ratioOut: 1.25, heightOut: 1.004184 },
    },
  ],
  refusals: [{ inputs: { distance: 3 }, message: 'exactly two' }],
});
