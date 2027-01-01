import { check, defineFormula, f } from 'formulast';
import { down, qty, unitOf, unitSystem, up } from '../_shared/units';

/** Plants in each row for a layout. */
export function layout(
  length: number,
  width: number,
  gap: number,
  between: number,
  staggered: boolean,
  edge: boolean,
) {
  const inset = edge ? 1 : 0;
  const fit = (space: number, step: number) =>
    space < step * inset - 1e-9 ? 0 : down(space / step) + 1 - inset;
  const pitch = staggered ? (gap * Math.sqrt(3)) / 2 : between;
  const rows = fit(width, pitch);
  const full = fit(length, gap);
  const short = staggered ? fit(length - gap / 2, gap) : full;
  const total = Math.ceil(rows / 2) * full + Math.floor(rows / 2) * short;
  return { rows, full, short, pitch, total };
}

export default defineFormula({
  title: 'Seed spacing',
  summary: 'Counts the plants that fit in a garden bed at a given spacing and the seeds to sow.',
  about:
    'Use the spacing printed on the seed packet or plant label. Rows suit vegetables that need room to walk or hoe between them. A staggered, triangular layout gives every plant the same distance to its six neighbors and fits about 15% more in large beds, which works well for ground cover and bulbs. By default each plant keeps half a spacing from the edge. Seeds to sow allows for the germination rate.',
  tags: [
    'plant spacing',
    'garden planner',
    'square foot gardening',
    'raised bed',
    'germination',
    'triangular spacing',
    'how many plants',
    'how many plants fit in my bed',
  ],
  equation:
    'plants per row = floor(length ÷ spacing)\nrows = floor(width ÷ row spacing)\nstaggered row spacing = spacing × √3 ÷ 2\nseeds = ceil(plants ÷ germination rate)',
  inputs: {
    units: unitSystem('m, cm', 'ft, in'),
    length: f.number({ label: 'Bed length', ...unitOf('m', 'ft'), min: 0.1, max: 1000 }),
    width: f.number({ label: 'Bed width', ...unitOf('m', 'ft'), min: 0.1, max: 1000 }),
    spacing: f.number({
      label: 'Spacing between plants',
      min: 1,
      max: 2000,
      ...unitOf('cm', 'in'),
    }),
    pattern: f.choice({
      label: 'Layout',
      default: 'grid',
      options: { grid: 'Rows', staggered: 'Staggered (triangular)' },
    }),
    rowSpacing: f.optional(
      f.number({
        label: 'Spacing between rows',
        min: 1,
        max: 2000,
        ...unitOf('cm', 'in'),
        when: { pattern: 'grid' },
        help: 'Leave blank for a square grid.',
      }),
    ),
    germination: f.percent({ label: 'Germination rate', min: 1, max: 100, default: 85 }),
    edgeMargin: f.boolean({
      label: 'Keep half a spacing from the edges',
      default: true,
      advanced: true,
    }),
  },
  outputs: {
    plants: f.integer({ label: 'Plants that fit' }),
    seeds: f.integer({ label: 'Seeds to sow' }),
    rows: f.integer({ label: 'Rows' }),
    perRow: f.integer({ label: 'Plants per row' }),
    perOffsetRow: f.optional(f.integer({ label: 'Plants in each offset row' })),
    rowGap: f.text({ label: 'Distance between rows' }),
    density: f.text({ label: 'Planting density' }),
  },
  compute: ({ units, length, width, spacing, pattern, rowSpacing, germination, edgeMargin }) => {
    const k = units === 'metric' ? 100 : 12;
    const staggered = pattern === 'staggered';
    const l = layout(length * k, width * k, spacing, rowSpacing ?? spacing, staggered, edgeMargin);
    check(
      l.total > 0,
      'No plant fits at this spacing. Check the bed size or turn off the edge margin.',
      'spacing',
    );
    return {
      plants: l.total,
      seeds: up(l.total / (germination / 100)),
      rows: l.rows,
      perRow: l.full,
      perOffsetRow: staggered && l.rows > 1 ? l.short : null,
      rowGap: qty(l.pitch, units === 'metric' ? 'cm' : 'in'),
      density: qty(l.total / (length * width), units === 'metric' ? 'per m²' : 'per ft²', 2),
    };
  },
  examples: [
    {
      title: 'Lettuce in a raised bed',
      inputs: { length: 2.4, width: 1.2, spacing: 20, rowSpacing: 30, germination: 80 },
      outputs: { plants: 48, perRow: 12, rows: 4, seeds: 60, rowGap: '30 cm' },
    },
    {
      title: 'Square foot garden, 4 × 8 ft',
      inputs: { units: 'imperial', length: 8, width: 4, spacing: 6, germination: 100 },
      outputs: { plants: 128, seeds: 128, density: '4 per ft²' },
    },
    {
      title: 'Staggered ground cover',
      inputs: { length: 3, width: 2, spacing: 50, pattern: 'staggered' },
      outputs: { rows: 4, perRow: 6, perOffsetRow: 5, plants: 22, seeds: 26, rowGap: '43.3 cm' },
    },
    {
      title: 'Plants on the edges',
      inputs: { length: 3, width: 1, spacing: 50, edgeMargin: false },
      outputs: { plants: 21, perRow: 7, rows: 3 },
    },
  ],
  refusals: [{ inputs: { length: 1, width: 1, spacing: 200 }, message: 'No plant fits' }],
});
