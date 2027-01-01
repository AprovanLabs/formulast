import { defineFormula, f } from 'formulast';
import { system, toBolt, unitsInput, up } from '../_shared/units';

const u = system();

export default defineFormula({
  title: 'Weaving warp and weft',
  summary: 'Estimates warp ends, warp length, and the warp and weft yarn for a weaving project.',
  about:
    'Start from the finished size of one piece. Cloth narrows and shortens as it is woven and wet finished, so the width in the reed and the woven length are increased by a percentage, often 10 to 20%. Loom waste is added once for the whole warp. About 18 in suits many rigid heddle looms and 27 to 36 in many floor looms. Weft is the width in the reed times the number of picks, plus an allowance for the yarn bending over and under the warp. The number of ends is rounded up. Weave and wash a sample when the final size matters.',
  tags: [
    'weaving',
    'warp',
    'weft',
    'loom',
    'sett',
    'ends per inch',
    'rigid heddle',
    'how much warp do i need',
  ],
  equation:
    'reed width = finished width × (1 + width allowance)\nends = ceil(reed width × sett)\nwoven length = pieces × finished length × (1 + length allowance)\nwarp length = woven length + unwoven gaps + loom waste\nwarp yarn = ends × warp length\nweft yarn = reed width × picks per unit × woven length × (1 + weft take-up)',
  sources: [
    {
      title:
        'Association of Weavers, Spinners and Dyers, calculating warp and weft for handspun yarn',
      url: 'https://www.wsd.org.uk/wp-content/uploads/2025/02/J293-Using-Handspun.pdf',
    },
  ],
  inputs: {
    units: unitsInput(),
    width: u.len('Finished width', [1, 120], [2, 300]),
    length: u.len('Finished length of one piece', [1, 2000], [2, 5000], {
      help: 'Include hems that are woven. Leave out fringe.',
    }),
    sett: u.input('Sett', ['ends/in', 1, 120], ['ends/10 cm', 4, 480], {
      help: 'Warp ends per inch, or per 10 cm.',
    }),
    picks: f.optional(
      u.input('Weft density', ['picks/in', 1, 200], ['picks/10 cm', 4, 800], {
        help: 'Leave blank to match the sett, as in a balanced weave.',
      }),
    ),
    pieces: f.integer({ label: 'Number of pieces', min: 1, max: 100, default: 1 }),
    gap: u.len('Unwoven gap between pieces', [0, 60, 0], [0, 150, 0], {
      help: 'Total fringe or space left between two neighboring pieces.',
    }),
    waste: u.len('Loom waste', [0, 120, 27], [0, 300, 70]),
    lengthExtra: f.percent({
      label: 'Length take-up and shrinkage',
      min: 0,
      max: 100,
      default: 10,
      help: 'Added to the finished length.',
    }),
    widthExtra: f.percent({
      label: 'Width draw-in and shrinkage',
      min: 0,
      max: 100,
      default: 10,
      help: 'Added to the finished width.',
    }),
    weftExtra: f.percent({
      label: 'Weft take-up',
      min: 0,
      max: 100,
      default: 10,
      advanced: true,
      help: 'Added to the length of each pick.',
    }),
    skein: f.optional(
      u.bolt('Yarn per skein or cone', [1, 100000], [1, 100000], {
        advanced: true,
        help: 'Optional. Counts skeins when warp and weft use the same yarn.',
      }),
    ),
  },
  outputs: {
    total: u.boltOut('Total yarn'),
    warp: u.boltOut('Warp yarn'),
    weft: u.boltOut('Weft yarn'),
    ends: f.integer({ label: 'Warp ends' }),
    warpLength: u.lenOut('Warp length to wind'),
    warpLengthBolt: f.number({
      label: 'Warp length in yards',
      unit: 'yd',
      follows: { units: { metric: { label: 'Warp length in meters', unit: 'm' } } },
    }),
    reed: u.lenOut('Width in the reed'),
    perPiece: u.lenOut('Length to weave per piece'),
    woven: u.lenOut('Total woven length'),
    skeins: f.optional(f.integer({ label: 'Skeins or cones' })),
  },
  compute: (i) => {
    const per = i.units === 'imperial' ? 1 : 10;
    const reed = i.width * (1 + i.widthExtra / 100);
    const ends = up((reed * i.sett) / per);
    const perPiece = i.length * (1 + i.lengthExtra / 100);
    const woven = perPiece * i.pieces;
    const warpLength = woven + i.gap * (i.pieces - 1) + i.waste;
    const warp = toBolt(ends * warpLength, i.units);
    const ppi = (i.picks ?? i.sett) / per;
    const weft = toBolt(reed * ppi * woven * (1 + i.weftExtra / 100), i.units);
    const total = warp + weft;
    return {
      total,
      warp,
      weft,
      ends,
      warpLength,
      warpLengthBolt: toBolt(warpLength, i.units),
      reed,
      perPiece,
      woven,
      skeins: i.skein === null ? null : up(total / i.skein),
    };
  },
  examples: [
    {
      title: 'Scarf on a rigid heddle loom',
      inputs: { width: 8, length: 70, sett: 10, waste: 18, skein: 200 },
      outputs: {
        total: 439.26666666666665,
        warp: 232.22222222222223,
        weft: 207.04444444444445,
        ends: 88,
        warpLength: 95.0,
        reed: 8.8,
        perPiece: 77.0,
        skeins: 3,
      },
    },
    {
      title: 'Four kitchen towels',
      inputs: {
        width: 18,
        length: 28,
        sett: 20,
        pieces: 4,
        gap: 2,
        waste: 36,
        lengthExtra: 15,
        widthExtra: 12,
      },
      outputs: {
        total: 3503.5715555555557,
        warp: 1916.7555555555555,
        weft: 1586.816,
        ends: 404,
        warpLength: 170.8,
        reed: 20.16,
        perPiece: 32.2,
      },
    },
    {
      title: 'Wool scarf in centimeters',
      inputs: {
        units: 'metric',
        width: 25,
        length: 180,
        sett: 40,
        picks: 36,
        lengthExtra: 15,
        widthExtra: 15,
      },
      outputs: {
        total: 554.2195,
        warp: 318.55,
        weft: 235.6695,
        ends: 115,
        warpLength: 277.0,
        reed: 28.75,
        perPiece: 207.0,
      },
    },
  ],
});
