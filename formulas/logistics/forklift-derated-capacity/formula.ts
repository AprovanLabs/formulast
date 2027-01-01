import { check, defineFormula, f } from 'formulast';
import { byUnits, unitsInput } from '../_shared/units';

const u = byUnits('us');

export default defineFormula({
  title: 'Forklift derated capacity',
  summary:
    'Estimates how much a forklift can lift when the load center is farther out than its rating.',
  about:
    'The capacity on a forklift’s data plate holds only up to the stated load center, the distance from the fork face to the load’s center of gravity. A longer or unevenly packed load moves that point forward and lowers what the truck can safely carry. This uses the field estimate published by OSHA, which scales capacity by the ratio of the two load centers. Capacity is never raised above the rating for shorter load centers. The estimate ignores lift height, mast tilt, side shift, and attachments, all of which can reduce capacity further.',
  tags: [
    'forklift capacity',
    'load center',
    'derated capacity',
    'forklift load chart',
    'load moment',
    'how much can a forklift lift',
    'osha',
  ],
  equation:
    'estimated capacity = rated capacity × rated load center ÷ actual load center\n(never more than the rated capacity)',
  sources: [
    {
      title: 'OSHA eTool: Powered industrial trucks, load composition',
      url: 'https://www.osha.gov/etools/powered-industrial-trucks/load-handling/load-composition',
    },
  ],
  caution:
    'Rough guide only. Follow the truck’s data plate and the manufacturer’s capacity chart, which take priority. Overloading can tip a forklift.',
  inputs: {
    units: unitsInput('us', 'mm, kg', 'in, lb'),
    rated: u.size('Rated capacity', 'kg', 'lb', 1, 200000),
    ratedCenter: u.preset('Rated load center', ['mm', 500], ['in', 24], { min: 1, max: 5000 }),
    given: f.choice({
      label: 'I know the',
      default: 'center',
      options: { center: 'Actual load center', length: 'Length of an even load' },
    }),
    center: f.optional(
      f.number({
        label: 'Actual load center',
        ...u.unit('mm', 'in'),
        min: 1,
        max: 20000,
        when: { given: 'center' },
        help: 'From the fork face to the load’s center of gravity.',
      }),
    ),
    length: f.optional(
      f.number({
        label: 'Load length along the forks',
        ...u.unit('mm', 'in'),
        min: 1,
        max: 40000,
        when: { given: 'length' },
        help: 'The center of gravity is taken at half this length.',
      }),
    ),
    offset: u.preset('Gap between fork face and load', ['mm', 0], ['in', 0], {
      max: 5000,
      when: { given: 'length' },
      advanced: true,
    }),
    load: f.optional(
      u.size('Load weight', 'kg', 'lb', 0, 200000, 'Optional. Checks a particular load.'),
    ),
  },
  outputs: {
    capacity: u.out('Estimated capacity', 'kg', 'lb', 0),
    used: u.out('Load center used', 'mm', 'in', 1),
    reduction: f.percent({ label: 'Reduction from the rating', decimals: 1 }),
    verdict: f.optional(f.text({ label: 'Check' })),
    margin: f.optional(
      u.out('Capacity to spare', 'kg', 'lb', 0, 'Negative means the load is over the estimate.'),
    ),
    farthest: f.optional(u.out('Farthest load center for this load', 'mm', 'in', 1)),
    table: f.table({
      label: 'Capacity by load center',
      columns: {
        center: u.out('Load center', 'mm', 'in', 0),
        capacity: u.out('Capacity', 'kg', 'lb', 0),
      },
    }),
  },
  compute: (i) => {
    const byLength = i.given === 'length';
    const given = byLength ? i.length : i.center;
    check(
      given !== null,
      byLength ? 'Enter the length of the load.' : 'Enter the actual load center.',
      byLength ? 'length' : 'center',
    );
    const used = byLength ? given! / 2 + i.offset : given!;
    const at = (c: number) => i.rated * Math.min(1, i.ratedCenter / c);
    const capacity = at(used);
    const margin = i.load === null ? null : capacity - i.load;
    return {
      capacity,
      used,
      reduction: 100 * (1 - capacity / i.rated),
      verdict:
        margin === null
          ? null
          : margin >= -1e-9
            ? 'Within this rough estimate'
            : 'Over the estimated capacity',
      margin,
      farthest: i.load && i.load <= i.rated ? (i.rated * i.ratedCenter) / i.load : null,
      table: [1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((k) => ({
        center: k * i.ratedCenter,
        capacity: at(k * i.ratedCenter),
      })),
    };
  },
  examples: [
    {
      title: 'OSHA example at 28 inches',
      inputs: { rated: 5000, center: 28, load: 4000 },
      outputs: { capacity: 4285.714286, reduction: 14.28571429, margin: 285.7142857, farthest: 30 },
    },
    {
      title: 'OSHA example at 36 inches',
      inputs: { rated: 4000, center: 36 },
      outputs: { capacity: 2666.666667 },
    },
    {
      title: 'Long even load in metric units',
      inputs: { units: 'metric', rated: 2500, given: 'length', length: 1600, load: 1800 },
      outputs: {
        capacity: 1562.5,
        used: 800,
        margin: -237.5,
        verdict: 'Over the estimated capacity',
      },
    },
    {
      title: 'Load center inside the rating',
      inputs: { rated: 3000, center: 18 },
      outputs: { capacity: 3000, reduction: 0 },
    },
  ],
  refusals: [{ inputs: { rated: 3000 }, message: 'load center' }],
});
