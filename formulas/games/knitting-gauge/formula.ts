import { check, defineFormula, f } from 'formulast';

const size = { unit: 'in', follows: { unit: { cm: { unit: 'cm' } } } };
const gauge = { unit: 'per 4 in', follows: { unit: { cm: { unit: 'per 10 cm' } } } };

export default defineFormula({
  title: 'Knitting gauge',
  summary:
    'Converts gauge and finished size into stitch and row counts, and adjusts a pattern to your gauge.',
  about:
    'Gauge is the number of stitches and rows in 4 inches or 10 cm of fabric. Measure it on a washed and blocked swatch. From your gauge and the size you want, this gives the stitches to cast on and the rows to work, rounded to fit a stitch repeat if you have one. If your gauge differs from a pattern’s, enter the pattern’s numbers to rescale its stitch count. The same arithmetic works for crochet.',
  tags: [
    'gauge',
    'tension',
    'knitting',
    'crochet',
    'cast on',
    'stitch count',
    'swatch',
    'how many stitches to cast on',
  ],
  equation:
    'stitches = width × stitch gauge ÷ swatch width\nrows = length × row gauge ÷ swatch width\nadjusted count = pattern count × your gauge ÷ pattern gauge\nfit to repeat = round((stitches − extra) ÷ repeat) × repeat + extra',
  inputs: {
    unit: f.choice({
      label: 'Units',
      default: 'in',
      options: { in: 'Inches (gauge over 4 in)', cm: 'Centimeters (gauge over 10 cm)' },
    }),
    stitches: f.number({ label: 'Stitches in your gauge', ...gauge, min: 1, max: 100 }),
    rows: f.number({ label: 'Rows in your gauge', ...gauge, min: 1, max: 200 }),
    width: f.number({ label: 'Finished width', ...size, min: 0.5, max: 1000 }),
    length: f.number({ label: 'Finished length', ...size, min: 0.5, max: 2000 }),
    repeat: f.integer({ label: 'Stitch repeat', min: 1, max: 200, default: 1, advanced: true }),
    extra: f.integer({
      label: 'Extra stitches outside the repeat',
      min: 0,
      max: 200,
      default: 0,
      advanced: true,
    }),
    patternStitches: f.optional(
      f.number({ label: 'Pattern stitch gauge', ...gauge, min: 1, max: 100, advanced: true }),
    ),
    patternCount: f.optional(
      f.integer({ label: 'Pattern stitch count', min: 1, max: 10000, advanced: true }),
    ),
  },
  outputs: {
    castOn: f.integer({ label: 'Stitches to cast on' }),
    rowCount: f.integer({ label: 'Rows to work' }),
    actualWidth: f.number({
      label: 'Width you will get',
      ...size,
      decimals: 2,
    }),
    totalStitches: f.integer({ label: 'Total stitches' }),
    adjusted: f.optional(f.integer({ label: 'Adjusted pattern stitch count' })),
    unadjustedWidth: f.optional(
      f.number({ label: 'Width if the pattern is unchanged', ...size, decimals: 2 }),
    ),
  },
  compute: ({
    unit,
    stitches,
    rows,
    width,
    length,
    repeat,
    extra,
    patternStitches,
    patternCount,
  }) => {
    const span = unit === 'in' ? 4 : 10;
    const fit = (n: number) => Math.max(1, Math.round((n - extra) / repeat)) * repeat + extra;
    const castOn = fit((width * stitches) / span);
    const rowCount = Math.max(1, Math.round((length * rows) / span));
    check(
      (patternStitches === null) === (patternCount === null),
      'Enter both the pattern gauge and its stitch count.',
      patternStitches === null ? 'patternStitches' : 'patternCount',
    );
    const has = patternStitches !== null && patternCount !== null;
    return {
      castOn,
      rowCount,
      actualWidth: (castOn * span) / stitches,
      totalStitches: castOn * rowCount,
      adjusted: has ? fit((patternCount * stitches) / patternStitches) : null,
      unadjustedWidth: has ? (patternCount * span) / stitches : null,
    };
  },
  examples: [
    {
      title: 'Scarf in worsted weight',
      inputs: { stitches: 18, rows: 24, width: 8, length: 60 },
      outputs: { castOn: 36, rowCount: 360, totalStitches: 12960 },
    },
    {
      title: 'Fitting a cable repeat',
      inputs: { stitches: 20, rows: 28, width: 20, length: 22, repeat: 12, extra: 2 },
      outputs: { castOn: 98, rowCount: 154, actualWidth: 19.6 },
    },
    {
      title: 'Adjusting a pattern',
      inputs: {
        unit: 'cm',
        stitches: 22,
        rows: 30,
        width: 50,
        length: 60,
        patternStitches: 20,
        patternCount: 100,
      },
      outputs: { castOn: 110, rowCount: 180, adjusted: 110, unadjustedWidth: 45.4545 },
      tolerance: 0.0001,
    },
  ],
  refusals: [
    {
      inputs: { stitches: 20, rows: 28, width: 10, length: 10, patternCount: 50 },
      message: 'pattern gauge',
    },
  ],
});
