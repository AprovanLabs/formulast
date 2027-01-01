import { check, defineFormula, f } from 'formulast';
import { fits, need, system, toBuy, unitsInput, up } from '../_shared/units';

const u = system();
const pleated = { style: ['knife', 'box'] };

export default defineFormula({
  title: 'Pleats and gathers',
  summary:
    'Works out the flat width of fabric and the pleat spacing for skirts, ruffles, and curtains.',
  about:
    'Enter the finished width the fabric must cover, such as a waist or a curtain rod. Gathers multiply that width by a fullness ratio. Each knife pleat hides twice its fold depth, and each box or inverted box pleat hides four times its depth. Pleats are spaced evenly along the width. Folds meet underneath when a knife pleat is as deep as its spacing, or a box pleat half as deep. Add a cut length to see how many widths of fabric to join and how much to buy. Every joined width loses the seam allowance at both ends, and each is bought at full width.',
  tags: [
    'pleats',
    'gathers',
    'knife pleat',
    'box pleat',
    'ruffle',
    'fullness',
    'sewing',
    'how much fabric for pleats',
    'how to calculate gathers',
  ],
  equation:
    'gathers: flat width = finished width × ratio\nhidden per pleat = 2 × depth (knife) or 4 × depth (box)\npleats: flat width = finished width + pleats × hidden\nspacing = finished width ÷ pleats\nrepeat on flat fabric = spacing + hidden',
  sources: [
    {
      title: 'Fabric Formula, Pleat Calculator',
      url: 'https://fabricformula.com/pleat-calculator/',
    },
    {
      title: 'Yuzu and Pear, Pleats Please!',
      url: 'https://yuzuandpear.com/blogs/sewing-tips/pleats-please',
    },
  ],
  inputs: {
    units: unitsInput(),
    style: f.choice({
      label: 'Style',
      default: 'knife',
      options: { knife: 'Knife pleats', box: 'Box or inverted box pleats', gather: 'Gathers' },
    }),
    finished: u.len('Finished width', [1, 1000], [2, 2500], {
      help: 'The width to cover once pleated or gathered.',
    }),
    ratio: f.number({
      label: 'Fullness ratio',
      unit: '×',
      min: 1,
      max: 6,
      default: 2,
      when: { style: 'gather' },
      help: '1.5 is light, 2 is medium, and 3 is full.',
    }),
    pleats: f.optional(f.integer({ label: 'Number of pleats', min: 1, max: 500, when: pleated })),
    depth: u.len('Fold depth', [0.125, 12, 1], [0.3, 30, 2.5], {
      when: pleated,
      help: 'From the outer fold to the inner fold of one tuck.',
    }),
    seam: u.len('Seam allowance at each end', [0, 6, 0.5], [0, 15, 1.5], {
      help: 'Added at both ends of the strip and at both sides of every join.',
    }),
    cutLength: f.optional(
      u.len('Cut length', [0.5, 300], [1, 750], {
        help: 'Optional. The top-to-bottom length of each piece, hems included, to estimate fabric.',
      }),
    ),
    fabricWidth: u.width(),
    buyStep: u.buyStep(),
  },
  outputs: {
    cutWidth: u.lenOut('Flat width to cut', { help: 'Includes the allowance at both ends.' }),
    flat: u.lenOut('Flat width before allowances'),
    fullness: f.number({ label: 'Fullness', unit: '×' }),
    spacing: f.optional(u.lenOut('Spacing between pleats')),
    hidden: f.optional(u.lenOut('Fabric hidden in each pleat')),
    repeat: f.optional(u.lenOut('Repeat marked on flat fabric')),
    firstMark: f.optional(
      u.lenOut('First mark from the cut edge', {
        help: 'Half a space plus the end allowance. Fold the hidden amount under there, then repeat.',
      }),
    ),
    overlap: f.optional(f.text({ label: 'Fit of the folds' })),
    widths: f.optional(f.integer({ label: 'Widths of fabric to join' })),
    buy: f.optional(u.boltOut('Fabric to buy')),
  },
  compute: ({
    units,
    style,
    finished,
    ratio,
    pleats,
    depth,
    seam,
    cutLength,
    fabricWidth,
    buyStep,
  }) => {
    let flat: number;
    let spacing: number | null = null;
    let hidden: number | null = null;
    let overlap: string | null = null;
    if (style === 'gather') flat = finished * ratio;
    else {
      const n = need(pleats, 'Enter the number of pleats.', 'pleats');
      const folds = style === 'knife' ? 1 : 2;
      spacing = finished / n;
      hidden = 2 * folds * depth;
      flat = finished + n * hidden;
      const full = spacing / folds;
      overlap = !fits(depth, full)
        ? 'Folds overlap underneath. Use fewer or shallower pleats to avoid bulk.'
        : fits(full, depth)
          ? 'Folds meet underneath.'
          : 'Folds leave a gap underneath.';
    }
    let widths: number | null = null;
    let buy: number | null = null;
    if (cutLength !== null) {
      const net = fabricWidth - 2 * seam;
      check(
        net > fabricWidth / 4,
        'The seam allowance uses up too much of the fabric width.',
        'seam',
      );
      widths = up(flat / net);
      buy = toBuy(widths * cutLength, units, buyStep);
    }
    return {
      cutWidth: flat + 2 * seam,
      flat,
      fullness: flat / finished,
      spacing,
      hidden,
      repeat: spacing === null ? null : spacing + hidden!,
      firstMark: style === 'knife' ? seam + spacing! / 2 : null,
      overlap,
      widths,
      buy,
    };
  },
  examples: [
    {
      title: 'Knife-pleated skirt',
      inputs: { style: 'knife', finished: 30, pleats: 15, cutLength: 26 },
      outputs: {
        spacing: 2.0,
        hidden: 2.0,
        repeat: 4.0,
        firstMark: 1.5,
        cutWidth: 61.0,
        flat: 60.0,
        fullness: 2.0,
        widths: 2,
        buy: 1.5,
      },
    },
    {
      title: 'Box-pleated valance',
      inputs: { style: 'box', finished: 48, pleats: 6, depth: 1.5, seam: 1 },
      outputs: {
        spacing: 8.0,
        hidden: 6.0,
        repeat: 14.0,
        cutWidth: 86.0,
        flat: 84.0,
        fullness: 1.75,
      },
    },
    {
      title: 'Gathered ruffle',
      inputs: { style: 'gather', finished: 60, ratio: 2.5, cutLength: 8 },
      outputs: { cutWidth: 151.0, flat: 150.0, fullness: 2.5, widths: 4, buy: 1.0 },
    },
    {
      title: 'Knife pleats in centimeters',
      inputs: {
        units: 'metric',
        style: 'knife',
        finished: 70,
        pleats: 14,
        depth: 2.5,
        cutLength: 60,
      },
      outputs: {
        spacing: 5.0,
        hidden: 5.0,
        repeat: 10.0,
        firstMark: 4.0,
        cutWidth: 143.0,
        flat: 140.0,
        fullness: 2.0,
        widths: 2,
        buy: 1.2,
      },
    },
  ],
  refusals: [{ inputs: { finished: 30 }, message: 'number of pleats' }],
});
