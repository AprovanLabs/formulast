import { check, defineFormula, f, radians } from 'formulast';
import { costOf, costOut, measure, system, toBolt, toBuy, unitsInput } from '../_shared/units';
import { arrange, box, COUNTS, SWEEP } from './shape';

const u = system();

export default defineFormula({
  title: 'Circle skirt',
  summary:
    'Finds the waist radius, hem length, and fabric for a full, half, or quarter circle skirt.',
  about:
    'A circle skirt is a ring, or part of one, whose inner arc matches the waist. Enter the finished waist of the skirt, including any ease. The waist and hem radii are on the stitching lines. Cut the waist curve one seam allowance closer to the center and the hem curve one hem allowance farther out, and add seam allowance beside each straight edge. Fabric is estimated by giving each piece its own rectangle on a single layer, so nesting pieces by hand can save some. Left blank, the number of pieces is the fewest that fit your fabric. A full circle in one piece has no side seams. The waistband is not included.',
  tags: [
    'circle skirt',
    'half circle skirt',
    'full circle skirt',
    'skirt radius',
    'sewing',
    'yardage',
    'how to calculate circle skirt',
    'how much fabric for a skirt',
  ],
  equation:
    'waist radius = waist ÷ sweep in radians\nhem radius = waist radius + length\nhem length = hem radius × sweep in radians\ncut waist radius = waist radius − seam allowance\ncut hem radius = hem radius + hem allowance',
  sources: [
    {
      title: 'Dresspatternmaking, Circle Skirts',
      url: 'https://dresspatternmaking.com/patternmaking-basics/garment-elements/skirts-e/circle-skirts',
    },
    {
      title: 'Ourlette, circle skirt radius and cutting allowances',
      url: 'https://ourlette.com/tools/circle-skirt-calculator',
    },
  ],
  inputs: {
    units: unitsInput(),
    waist: u.len('Waist', [10, 100], [25, 250], {
      help: 'Finished waist of the skirt, including any ease you want.',
    }),
    length: u.len('Skirt length', [2, 80], [5, 200], {
      help: 'From the waist seam to the finished hem.',
    }),
    fullness: f.choice({
      label: 'Fullness',
      default: 'full',
      options: {
        full: 'Full circle',
        threeQuarter: 'Three-quarter circle',
        half: 'Half circle',
        quarter: 'Quarter circle',
        double: 'Double circle',
      },
    }),
    fabricWidth: u.width(58, 145),
    panels: f.optional(
      f.integer({
        label: 'Number of pieces',
        min: 1,
        max: 16,
        help: 'Leave blank for the fewest pieces that fit the fabric.',
      }),
    ),
    seam: u.len('Seam allowance', [0, 2, 0.5], [0, 5, 1.5], { advanced: true }),
    hem: u.len('Hem allowance', [0, 4, 0.5], [0, 10, 1.5], { advanced: true }),
    buyStep: u.buyStep(),
    price: u.price(),
  },
  outputs: {
    radius: u.lenOut('Waist radius', {
      decimals: 2,
      help: 'From the center to the waist stitching line.',
    }),
    buy: u.boltOut('Fabric to buy'),
    hemRadius: u.lenOut('Hem radius', { decimals: 2 }),
    cutWaist: u.lenOut('Cutting radius at the waist', { decimals: 2 }),
    cutHem: u.lenOut('Cutting radius at the hem', { decimals: 2 }),
    hemLength: u.lenOut('Hem length', { decimals: 2 }),
    sweep: f.number({ label: 'Sweep of the whole skirt', unit: '°' }),
    pieces: f.integer({ label: 'Pieces to cut' }),
    pieceAngle: f.number({ label: 'Angle of each piece', unit: '°' }),
    sideSeam: f.optional(u.lenOut('Allowance beside each straight edge', { decimals: 2 })),
    pieceWidth: u.lenOut('Width each piece takes across', { decimals: 2 }),
    pieceLength: u.lenOut('Length each piece takes along', { decimals: 2 }),
    across: f.integer({ label: 'Pieces side by side' }),
    needed: u.boltOut('Fabric before rounding', { decimals: 2 }),
    cost: costOut,
  },
  compute: ({ units, waist, length, fullness, fabricWidth, panels, seam, hem, buyStep, price }) => {
    const sweep = SWEEP[fullness];
    const radius = waist / radians(sweep);
    const cutWaist = radius - seam;
    check(cutWaist > 0, 'The seam allowance is larger than the waist radius.', 'seam');
    const hemRadius = radius + length;
    const cutHem = hemRadius + hem;
    if (panels !== null && fullness === 'double')
      check(
        panels >= 2 && panels % 2 === 0,
        'Cut a double circle in an even number of at least 2 pieces.',
        'panels',
      );
    let found: { n: number; lay: NonNullable<ReturnType<typeof arrange>> } | null = null;
    let narrowest = 0;
    for (const n of panels === null ? COUNTS[fullness] : [panels]) {
      const b = box(sweep / n, cutWaist, cutHem, seam);
      narrowest = Math.min(b.w, b.h);
      const lay = arrange(n, b.w, b.h, fabricWidth);
      if (lay) {
        found = { n, lay };
        break;
      }
    }
    check(
      found,
      `Each piece needs fabric at least ${measure(narrowest, units)} wide. ${panels === null ? 'Choose wider fabric or a shorter skirt.' : 'Use more pieces or wider fabric.'}`,
      panels === null ? 'fabricWidth' : 'panels',
    );
    const { n, lay } = found;
    const buy = toBuy(lay.length, units, buyStep);
    return {
      radius,
      buy,
      hemRadius,
      cutWaist,
      cutHem,
      hemLength: hemRadius * radians(sweep),
      sweep,
      pieces: n,
      pieceAngle: sweep / n,
      sideSeam: sweep / n >= 360 ? null : seam,
      pieceWidth: lay.w,
      pieceLength: lay.h,
      across: lay.across,
      needed: toBolt(lay.length, units),
      cost: costOf(price, buy),
    };
  },
  examples: [
    {
      title: 'Knee-length full circle',
      inputs: { waist: 28, length: 26, fullness: 'full' },
      outputs: {
        radius: 4.45634,
        hemRadius: 30.45634,
        cutWaist: 3.95634,
        cutHem: 30.95634,
        hemLength: 191.3628,
        pieces: 2,
        pieceAngle: 180.0,
        across: 1,
        needed: 3.43959,
        buy: 3.5,
      },
      tolerance: 0.001,
    },
    {
      title: 'Half circle skirt',
      inputs: { waist: 30, length: 22, fullness: 'half' },
      outputs: {
        radius: 9.5493,
        hemRadius: 31.5493,
        cutWaist: 9.0493,
        cutHem: 32.0493,
        hemLength: 99.115,
        pieces: 1,
        pieceAngle: 180.0,
        across: 1,
        needed: 1.78052,
        buy: 1.875,
      },
      tolerance: 0.001,
    },
    {
      title: 'Quarter circle skirt',
      inputs: { waist: 26, length: 18, fullness: 'quarter', fabricWidth: 44 },
      outputs: {
        radius: 16.55211,
        hemRadius: 34.55211,
        cutWaist: 16.05211,
        cutHem: 35.05211,
        hemLength: 54.2743,
        pieces: 1,
        pieceAngle: 90.0,
        across: 1,
        needed: 1.39662,
        buy: 1.5,
      },
      tolerance: 0.001,
    },
    {
      title: 'Three-quarter circle in centimeters',
      inputs: { units: 'metric', waist: 72, length: 60, fullness: 'threeQuarter' },
      outputs: {
        radius: 15.27887,
        hemRadius: 75.27887,
        cutWaist: 13.77887,
        cutHem: 76.77887,
        hemLength: 354.7433,
        pieces: 1,
        pieceAngle: 270.0,
        across: 1,
        needed: 1.53558,
        buy: 1.6,
      },
      tolerance: 0.001,
    },
    {
      title: 'Double circle dance skirt',
      inputs: { waist: 26, length: 16, fullness: 'double', panels: 4 },
      outputs: {
        radius: 2.06901,
        hemRadius: 18.06901,
        cutWaist: 1.56901,
        cutHem: 18.56901,
        hemLength: 227.0619,
        pieces: 4,
        pieceAngle: 180.0,
        across: 3,
        needed: 2.06322,
        buy: 2.125,
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { waist: 28, length: 24, fullness: 'double', panels: 1 }, message: 'at least 2' },
    { inputs: { waist: 28, length: 40, panels: 1 }, message: 'more pieces' },
  ],
});
