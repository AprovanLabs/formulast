import { check, defineFormula, f } from 'formulast';
import { maybe, need, sized, sizedOut, unitsInput } from '../_shared/shop-units';

export default defineFormula({
  title: 'Frame and mat',
  summary: 'Works out mat borders, the mat opening, and the moulding length for framing a picture.',
  about:
    'Start from the size of the artwork, meaning the part you want to frame. The mat opening is cut slightly smaller so the mat overlaps each edge. Either choose the borders or fit the art into a frame you already have, where it is centered side to side. Moulding length is the outside perimeter of the frame, which is twice the width plus height plus eight times the moulding width, with extra for waste. The outside size ignores the small overlap of the frame’s lip over the mat. For no mat, choose a border of 0 and set the overlap to 0.',
  tags: [
    'mat calculator',
    'picture frame',
    'mat opening',
    'moulding length',
    'frame molding',
    'bottom weighted mat',
    'united inches',
    'how much moulding for a frame',
  ],
  equation:
    'opening = art − 2 × overlap\nmat = opening + borders\nmoulding = 2 × (W + H) + 8 × moulding width\nlong point of each rail = side + 2 × moulding width',
  sources: [
    {
      title: 'RailChop, United inch calculator for picture frames (moulding length formula)',
      url: 'https://railchop.com/united-inch-calculator/',
    },
  ],
  inputs: {
    units: unitsInput(),
    artWidth: sized('Artwork width', [1, 120], [25, 3000]),
    artHeight: sized('Artwork height', [1, 120], [25, 3000]),
    fit: f.choice({
      label: 'Size the mat by',
      options: { borders: 'Choosing borders', frame: 'Fitting an existing frame' },
      default: 'borders',
    }),
    border: sized('Side and top border', [0, 24, 2.5], [0, 600, 60], {
      when: { fit: 'borders' },
    }),
    frameWidth: maybe('Frame width inside', [1, 200], [25, 5000], { when: { fit: 'frame' } }),
    frameHeight: maybe('Frame height inside', [1, 200], [25, 5000], { when: { fit: 'frame' } }),
    weighting: sized('Extra on the bottom border', [0, 12, 0], [0, 300, 0], {
      help: 'Makes the bottom border wider than the top.',
    }),
    overlap: sized('Mat overlap on each edge', [0, 2, 0.25], [0, 50, 5], {
      help: 'How much of the artwork the mat covers.',
    }),
    moulding: sized('Moulding width', [0.1, 12, 1.5], [3, 300, 40]),
    waste: f.percent({ label: 'Moulding waste allowance', min: 0, max: 100, default: 10 }),
  },
  outputs: {
    mouldingLength: sizedOut('Moulding to buy', { in: ['ft', 'm'], help: 'Includes waste.' }),
    matWidth: sizedOut('Mat width'),
    matHeight: sizedOut('Mat height'),
    openingWidth: sizedOut('Opening width'),
    openingHeight: sizedOut('Opening height'),
    side: sizedOut('Left and right borders'),
    top: sizedOut('Top border'),
    bottom: sizedOut('Bottom border'),
    outsideWidth: sizedOut('Outside width of frame'),
    outsideHeight: sizedOut('Outside height of frame'),
    netLength: sizedOut('Moulding without waste', { in: ['ft', 'm'] }),
    united: sizedOut('Width plus height', {
      in: ['in', 'cm'],
      help: 'Half the perimeter, which frame shops often price by (united inches).',
    }),
  },
  headline: { fit: { frame: 'side' } },
  compute: (i) => {
    const ow = i.artWidth - 2 * i.overlap;
    const oh = i.artHeight - 2 * i.overlap;
    check(ow > 0 && oh > 0, 'The overlap covers the whole artwork.', 'overlap');
    let side = i.border;
    let top = i.border;
    if (i.fit === 'frame') {
      side = (need(i.frameWidth, 'frameWidth', 'frame width') - ow) / 2;
      top = (need(i.frameHeight, 'frameHeight', 'frame height') - oh - i.weighting) / 2;
      check(side >= -1e-9, 'The frame is too narrow for this opening.', 'frameWidth');
      check(
        top >= -1e-9,
        'The frame is too short for this opening and bottom border.',
        'frameHeight',
      );
      side = Math.max(0, side);
      top = Math.max(0, top);
    }
    const bottom = top + i.weighting;
    const mw = ow + 2 * side;
    const mh = oh + top + bottom;
    const us = i.units === 'imperial';
    const net = (2 * (mw + mh) + 8 * i.moulding) / (us ? 12 : 1000);
    return {
      mouldingLength: net * (1 + i.waste / 100),
      matWidth: mw,
      matHeight: mh,
      openingWidth: ow,
      openingHeight: oh,
      side,
      top,
      bottom,
      outsideWidth: mw + 2 * i.moulding,
      outsideHeight: mh + 2 * i.moulding,
      netLength: net,
      united: (mw + mh) / (us ? 1 : 10),
    };
  },
  examples: [
    {
      title: '8 × 10 print with 2.5 in borders',
      inputs: { artWidth: 8, artHeight: 10 },
      outputs: {
        matWidth: 12.5,
        matHeight: 14.5,
        openingWidth: 7.5,
        openingHeight: 9.5,
        outsideWidth: 15.5,
        netLength: 5.5,
        mouldingLength: 6.05,
        united: 27,
      },
    },
    {
      title: '16 × 20 frame with no mat',
      inputs: { artWidth: 16, artHeight: 20, border: 0, overlap: 0, waste: 0 },
      outputs: { mouldingLength: 7, united: 36 },
    },
    {
      title: 'Fit an 8 × 10 into an 11 × 14 frame',
      inputs: {
        artWidth: 8,
        artHeight: 10,
        fit: 'frame',
        frameWidth: 11,
        frameHeight: 14,
        weighting: 0.5,
      },
      outputs: { side: 1.75, top: 2, bottom: 2.5, matHeight: 14 },
    },
    {
      title: 'Metric print with weighted bottom',
      inputs: { units: 'metric', artWidth: 300, artHeight: 400, weighting: 10 },
      outputs: {
        matWidth: 410,
        matHeight: 520,
        bottom: 70,
        netLength: 2.18,
        mouldingLength: 2.398,
        united: 93,
      },
    },
    {
      title: 'Metric print in a 400 × 500 frame',
      inputs: {
        units: 'metric',
        artWidth: 240,
        artHeight: 300,
        fit: 'frame',
        frameWidth: 400,
        frameHeight: 500,
      },
      outputs: { side: 85, top: 105, bottom: 105 },
    },
  ],
  refusals: [
    {
      inputs: { artWidth: 11, artHeight: 14, fit: 'frame', frameWidth: 8, frameHeight: 20 },
      message: 'too narrow',
    },
  ],
});
