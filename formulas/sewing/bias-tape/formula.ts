import { check, defineFormula, f } from 'formulast';
import { fits, system, toBolt, toBuy, unitsInput, upTo } from '../_shared/units';

const u = system();

export default defineFormula({
  title: 'Bias tape',
  summary:
    'Finds the square of fabric for a length of continuous bias strip, or the yield of a square.',
  about:
    'Continuous bias strip uses nearly the whole area of a square of fabric, so the side of the square is the square root of the strip length times its cut width. Give the length you need or the square you have. Single-fold tape is cut twice its finished width and double-fold tape four times. For quilt binding folded in half, enter the cut width directly, often 2 1/2 in. The extra allowance covers seams and trimmed ends. A square to cut is rounded up to the next half inch or whole centimeter. If your tape maker lists a strip width, use that as the cut width.',
  tags: [
    'bias tape',
    'bias binding',
    'continuous bias',
    'bias strip',
    'double fold bias tape',
    'sewing',
    'how much fabric for bias tape',
  ],
  equation:
    'cut width = finished width × 2 (single fold) or × 4 (double fold)\nsquare side = √(length × (1 + extra) × cut width)\nyield = side² ÷ cut width ÷ (1 + extra)',
  sources: [
    {
      title: 'Geta’s Quilting Studio, Continuous bias binding formulas',
      url: 'https://www.getasquiltingstudio.com/2018/04/continuous-bias-binding-cheat-sheets-formulas-and-more.html',
    },
    {
      title: 'Seamwork, How to Make Bias Tape',
      url: 'https://www.seamwork.com/sewing-tutorials/how-to-make-bias-tape',
    },
  ],
  inputs: {
    units: unitsInput(),
    length: f.optional(
      u.len('Length of tape needed', [1, 5000], [2, 12000], {
        help: 'Fill in this or the square you have.',
      }),
    ),
    square: f.optional(
      u.len('Side of the square you have', [2, 130], [5, 330], {
        help: 'Fill in this or the length you need.',
      }),
    ),
    fold: f.choice({
      label: 'Width given as',
      default: 'double',
      options: {
        double: 'Finished double-fold tape',
        single: 'Finished single-fold tape',
        cut: 'Cut width of the strip',
      },
    }),
    width: u.len('Finished width of tape', [0.125, 3, 0.5], [0.3, 8, 1.25], {
      when: { fold: ['double', 'single'] },
    }),
    strip: u.len('Cut width of strip', [0.5, 10, 2.5], [1, 25, 6.5], {
      when: { fold: 'cut' },
    }),
    extra: f.percent({
      label: 'Extra for seams and ends',
      min: 0,
      max: 100,
      default: 10,
    }),
    fabricWidth: u.width(42, 106, { advanced: true }),
    buyStep: u.buyStep(),
  },
  solve: { inputs: ['length', 'square'], count: 1 },
  headline: 'lead',
  outputs: {
    side: u.lenOut('Side of square'),
    usable: u.lenOut('Usable length of tape'),
    usableBolt: f.number({
      label: 'Usable length in yards',
      unit: 'yd',
      follows: { units: { metric: { label: 'Usable length in meters', unit: 'm' } } },
    }),
    cutWidth: u.lenOut('Cut width of strip'),
    maker: f.optional(u.lenOut('Tape maker size')),
    exactSide: f.optional(u.lenOut('Side before rounding')),
    fullYield: u.lenOut('Length before allowance'),
    buy: f.optional(u.boltOut('Fabric to buy')),
    note: f.optional(f.text({ label: 'Note' })),
    lead: f.text({ label: 'Leading result' }),
  },
  compute: ({ units, length, square, fold, width, strip, extra, fabricWidth, buyStep }) => {
    check(
      (length === null) !== (square === null),
      'Enter either the length you need or the side of your square.',
      'length',
    );
    const cutWidth = fold === 'cut' ? strip : width * (fold === 'double' ? 4 : 2);
    const k = 1 + extra / 100;
    const exactSide = length === null ? null : Math.sqrt(length * k * cutWidth);
    const side = exactSide === null ? square! : upTo(exactSide, units === 'imperial' ? 0.5 : 1);
    check(
      side >= 2 * cutWidth,
      'The square is too small for a strip this wide.',
      length === null ? 'square' : 'length',
    );
    const fullYield = (side * side) / cutWidth;
    const usable = fullYield / k;
    const onBolt = fits(side, fabricWidth);
    return {
      side,
      usable,
      usableBolt: toBolt(usable, units),
      cutWidth,
      maker: fold === 'cut' ? null : cutWidth / 2,
      exactSide,
      fullYield,
      buy: onBolt ? toBuy(side, units, buyStep) : null,
      note: onBolt
        ? null
        : 'This square is wider than the fabric. Use wider fabric, or split the length between smaller squares.',
      lead: length === null ? 'usable' : 'side',
    };
  },
  examples: [
    {
      title: 'Double-fold tape for an apron',
      inputs: { length: 180 },
      outputs: {
        side: 20.0,
        cutWidth: 2.0,
        usable: 181.8181818181818,
        fullYield: 200.0,
        buy: 0.625,
      },
    },
    {
      title: 'Single-fold tape for necklines',
      inputs: { length: 120, width: 0.5, fold: 'single' },
      outputs: {
        side: 11.5,
        cutWidth: 1.0,
        usable: 120.22727272727273,
        fullYield: 132.25,
        buy: 0.375,
      },
    },
    {
      title: 'Quilt binding from a fat quarter',
      inputs: { square: 18, fold: 'cut', extra: 0 },
      outputs: { side: 18.0, cutWidth: 2.5, usable: 129.6, fullYield: 129.6, buy: 0.5 },
    },
    {
      title: 'Metric double-fold tape',
      inputs: { units: 'metric', length: 500 },
      outputs: {
        side: 53.0,
        cutWidth: 5.0,
        usable: 510.72727272727275,
        fullYield: 561.8,
        buy: 0.6,
      },
    },
    {
      title: 'Too much for one square',
      inputs: { length: 1000, fold: 'cut' },
      outputs: {
        side: 52.5,
        cutWidth: 2.5,
        usable: 1002.2727272727273,
        fullYield: 1102.5,
        buy: null,
      },
    },
  ],
  refusals: [
    { inputs: {}, message: 'either' },
    { inputs: { length: 100, square: 20 }, message: 'either' },
  ],
});
