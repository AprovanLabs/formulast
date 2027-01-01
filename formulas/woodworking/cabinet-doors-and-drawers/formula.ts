import { check, defineFormula, f } from 'formulast';
import { maybe, maybeOut, sized, sizedOut, tape, tapeOut, unitsInput } from '../_shared/shop-units';

export default defineFormula({
  title: 'Cabinet doors and drawers',
  summary:
    'Sizes cabinet doors, drawer fronts, and drawer boxes from the opening and the overlay or inset gap.',
  about:
    'Measure the clear opening between the face frame members or, on a frameless cabinet, between the inside faces of the box. Overlay fronts extend past the opening by the same amount on all four sides; inset fronts sit inside it with a gap all around. Several fronts in one opening are split evenly. For drawer boxes, the default side clearance follows common ball-bearing slides, which want a box 1 1/16 in (27 mm) narrower than the opening. Undermount slides have their own rules, so take clearances from your slide’s instructions. Box parts assume butt joints with the front and back between full-length sides.',
  tags: [
    'cabinet door size',
    'drawer front size',
    'drawer box size',
    'overlay',
    'inset doors',
    'face frame',
    'frameless cabinet',
    'what size cabinet door',
  ],
  equation:
    'overall = opening + 2 × overlay, or opening − 2 × inset gap\neach front = (overall − (n − 1) × gap between) ÷ n\nbox width = opening width − 2 × slide clearance\nbox height = (opening height − (n − 1) × gap between) ÷ n − vertical clearance',
  sources: [
    {
      title: 'Accuride 3832EC drawer slide data sheet',
      url: 'https://www.accuride.com/media/amasty/amfile/attach/d4ba99d10b86f194bef3fdc51f9ccb24.pdf',
    },
  ],
  inputs: {
    units: unitsInput(),
    kind: f.choice({
      label: 'What fills the opening',
      options: { door: 'One door', pair: 'Pair of doors', drawers: 'Drawers' },
      default: 'pair',
    }),
    openingWidth: sized('Opening width', [2, 120], [50, 3000]),
    openingHeight: sized('Opening height', [2, 120], [50, 3000]),
    drawers: f.integer({
      label: 'Drawers stacked in the opening',
      min: 1,
      max: 12,
      default: 3,
      when: { kind: 'drawers' },
    }),
    fit: f.choice({
      label: 'Fit',
      options: { overlay: 'Overlay', inset: 'Inset' },
      default: 'overlay',
    }),
    overlay: sized('Overlay on each side', [0, 2, 0.5], [0, 50, 16], {
      when: { fit: 'overlay' },
      help: 'How far the front extends past the edge of the opening.',
    }),
    reveal: sized('Inset gap on each side', [0, 1, 0.09375], [0, 25, 2.5], {
      when: { fit: 'inset' },
    }),
    between: sized('Gap between fronts', [0, 1, 0.125], [0, 25, 3], {
      when: { kind: ['pair', 'drawers'] },
    }),
    slide: sized('Slide clearance per side', [0, 3, 0.53125], [0, 75, 13.5], {
      when: { kind: 'drawers' },
      help: 'Space between the drawer box and each side of the opening.',
    }),
    vertical: sized('Total clearance above and below box', [0, 6, 1], [0, 150, 25], {
      when: { kind: 'drawers' },
    }),
    boxDepth: maybe('Drawer box depth', [2, 60], [50, 1500], {
      when: { kind: 'drawers' },
      help: 'Optional. Usually the slide length.',
    }),
    stock: sized('Drawer box stock thickness', [0.2, 2, 0.5], [5, 50, 12], {
      when: { kind: 'drawers' },
      advanced: true,
    }),
  },
  outputs: {
    frontWidth: sizedOut('Width of each front'),
    frontHeight: sizedOut('Height of each front'),
    widthFraction: tapeOut('Front width'),
    heightFraction: tapeOut('Front height'),
    fronts: f.integer({ label: 'Fronts' }),
    boxWidth: maybeOut('Drawer box width'),
    boxHeight: maybeOut('Drawer box height'),
    boxDepthOut: maybeOut('Drawer side length'),
    endLength: maybeOut('Box front and back length', { help: 'Fits between the two sides.' }),
  },
  compute: (i) => {
    const grow = i.fit === 'overlay' ? 2 * i.overlay : -2 * i.reveal;
    const across = i.kind === 'pair' ? 2 : 1;
    const stack = i.kind === 'drawers' ? i.drawers : 1;
    const frontWidth = (i.openingWidth + grow - (across - 1) * i.between) / across;
    const frontHeight = (i.openingHeight + grow - (stack - 1) * i.between) / stack;
    check(
      Math.min(i.openingWidth, i.openingHeight) + grow > 0,
      'The inset gaps leave no room for a front.',
      'reveal',
    );
    check(frontWidth > 0 && frontHeight > 0, 'The gaps leave no room for the fronts.', 'between');
    const drawers = i.kind === 'drawers';
    const boxWidth = i.openingWidth - 2 * i.slide;
    const boxHeight = (i.openingHeight - (stack - 1) * i.between) / stack - i.vertical;
    const endLength = boxWidth - 2 * i.stock;
    if (drawers) {
      check(endLength > 0, 'The slide clearance and stock leave no room inside the box.', 'slide');
      check(boxHeight > 0, 'The vertical clearance leaves no room for a drawer box.', 'vertical');
      check(
        i.boxDepth === null || i.boxDepth > 2 * i.stock,
        'The drawer box must be deeper than twice its stock thickness.',
        'boxDepth',
      );
    }
    return {
      frontWidth,
      frontHeight,
      widthFraction: tape(i.units, frontWidth),
      heightFraction: tape(i.units, frontHeight),
      fronts: across * stack,
      boxWidth: drawers ? boxWidth : null,
      boxHeight: drawers ? boxHeight : null,
      boxDepthOut: drawers ? i.boxDepth : null,
      endLength: drawers ? endLength : null,
    };
  },
  examples: [
    {
      title: 'Pair of overlay doors',
      inputs: { openingWidth: 27, openingHeight: 24 },
      outputs: {
        frontWidth: 13.9375,
        frontHeight: 25,
        widthFraction: '13 15/16″',
        fronts: 2,
        boxWidth: null,
      },
    },
    {
      title: 'Single inset door',
      inputs: { kind: 'door', fit: 'inset', openingWidth: 15, openingHeight: 24 },
      outputs: { frontWidth: 14.8125, frontHeight: 23.8125, fronts: 1 },
    },
    {
      title: 'Stack of three drawers',
      inputs: { kind: 'drawers', openingWidth: 15, openingHeight: 24, boxDepth: 20 },
      outputs: {
        frontWidth: 16,
        frontHeight: 8.25,
        boxWidth: 13.9375,
        boxHeight: 6.916667,
        boxDepthOut: 20,
        endLength: 12.9375,
      },
      tolerance: 1e-5,
    },
    {
      title: 'Metric frameless drawers',
      inputs: {
        units: 'metric',
        kind: 'drawers',
        openingWidth: 564,
        openingHeight: 684,
        drawers: 4,
        boxDepth: 500,
      },
      outputs: {
        frontWidth: 596,
        frontHeight: 176.75,
        boxWidth: 537,
        boxHeight: 143.75,
        endLength: 513,
      },
    },
    {
      title: 'Metric inset pair',
      inputs: { units: 'metric', fit: 'inset', openingWidth: 700, openingHeight: 600 },
      outputs: { frontWidth: 346, frontHeight: 595 },
    },
  ],
  refusals: [
    {
      inputs: { kind: 'drawers', openingWidth: 15, openingHeight: 4, drawers: 4 },
      message: 'vertical clearance',
    },
  ],
});
