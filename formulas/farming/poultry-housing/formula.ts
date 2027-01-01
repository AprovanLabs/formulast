import { defineFormula, f } from 'formulast';
import { ceil, floor, measure, result, units } from '../_shared/common';

/** Indoor min and max, outdoor min and max (ft²), roost and feeder (in), nests. */
const BIRDS = {
  layers: [3, 4, 10, 10, 8, 10, 2, 3, true],
  bantams: [2, 3, 5, 8, 8, 10, 1, 1, true],
  meat: [3, 4, 10, 10, 8, 10, 2, 3, false],
  quail: [1, 1, 4, 4, 0, 0, 1, 1, true],
  turkeys: [6, 6, 20, 20, 0, 0, 2, 3, true],
  pheasants: [5, 5, 25, 25, 0, 0, 2, 3, true],
  ducks: [5, 5, 15, 15, 0, 0, 2, 3, true],
  geese: [15, 15, 30, 30, 0, 0, 2, 3, true],
} as const;

const FT2 = 0.09290304;

export default defineFormula({
  title: 'Poultry housing',
  summary: 'Sizes the coop, run, roosts, nest boxes, and feeder space for a small flock.',
  about:
    'Applies extension guidelines for small flocks. Where a guideline gives a range, the roomier figure is used unless you ask for the minimum. Birds kept indoors all the time need more floor space than this, and ducks and geese do best with more outdoor room than the minimum shown. One nest box serves four or five laying birds, and meat birds need none. Roost length is given for chickens; heavy meat birds and turkeys prefer low platforms, and waterfowl don’t perch. Enter the size of a coop you already have to see how many birds it fits.',
  tags: [
    'chicken coop',
    'coop size',
    'poultry',
    'chickens',
    'how big should my coop be',
    'nest boxes',
    'chicken run',
    'backyard chickens',
  ],
  equation: 'area = birds × area per bird\nnest boxes = laying birds ÷ birds per box, rounded up',
  sources: [
    {
      title: 'Virginia Cooperative Extension 2902-1092: Small-scale Poultry Housing',
      url: 'https://www.pubs.ext.vt.edu/2902/2902-1092/2902-1092.html',
    },
  ],
  inputs: {
    bird: f.choice({
      label: 'Birds',
      default: 'layers',
      options: {
        layers: 'Laying hens',
        bantams: 'Bantam chickens',
        meat: 'Meat chickens',
        quail: 'Quail',
        turkeys: 'Turkeys',
        pheasants: 'Pheasants',
        ducks: 'Ducks',
        geese: 'Geese',
      },
    }),
    count: f.integer({ label: 'Number of birds', min: 1, max: 10000 }),
    units: units(),
    space: f.choice({
      label: 'Space allowance',
      default: 'roomy',
      options: { roomy: 'Roomier end of the range', minimum: 'Minimum' },
    }),
    perNest: f.integer({
      label: 'Birds per nest box',
      min: 1,
      max: 10,
      default: 4,
      advanced: true,
    }),
    existing: f.optional(
      measure('ft²', 'm²', {
        label: 'Floor area of an existing coop',
        min: 1,
        max: 1e6,
        help: 'Optional. Shows how many birds it holds.',
      }),
    ),
  },
  outputs: {
    coop: result('Coop floor area', 'ft²', 'm²', 1),
    run: result('Outdoor run area', 'ft²', 'm²', 1),
    roost: f.optional(result('Roost length', 'ft', 'm', 1)),
    nests: f.optional(f.integer({ label: 'Nest boxes' })),
    feeder: result('Feeder and waterer length, each', 'in', 'cm', 0),
    capacity: f.optional(f.integer({ label: 'Birds the existing coop holds' })),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ bird, count, units, space, perNest, existing }) => {
    const [i0, i1, o0, o1, r0, r1, f0, f1, lays] = BIRDS[bird];
    const roomy = space === 'roomy';
    const us = units === 'us';
    const a = us ? 1 : FT2;
    const inside = roomy ? i1 : i0;
    const roost = (roomy ? r1 : r0) * count;
    const feeder = (roomy ? f1 : f0) * count;
    const note =
      bird === 'meat' || bird === 'turkeys'
        ? 'Heavy birds often prefer a low, wide platform to a narrow perch.'
        : bird === 'ducks' || bird === 'geese'
          ? 'The run area is a minimum. Give waterfowl more room and water deep enough to bathe in.'
          : null;
    return {
      coop: inside * count * a,
      run: (roomy ? o1 : o0) * count * a,
      roost: roost ? (us ? roost / 12 : roost * 0.0254) : null,
      nests: lays ? ceil(count / perNest) : null,
      feeder: us ? feeder : feeder * 2.54,
      capacity: existing === null ? null : floor(existing / (inside * a)),
      note,
    };
  },
  examples: [
    {
      title: 'Ten laying hens',
      inputs: { count: 10, existing: 64 },
      outputs: { coop: 40, run: 100, roost: 8.333333, nests: 3, feeder: 30, capacity: 16 },
    },
    {
      title: 'Bantams at minimum space',
      inputs: { bird: 'bantams', count: 12, space: 'minimum', perNest: 5 },
      outputs: { coop: 24, run: 60, roost: 8, nests: 3, feeder: 12 },
    },
    {
      title: 'Meat chickens',
      inputs: { bird: 'meat', count: 25 },
      outputs: { coop: 100, run: 250, nests: null },
    },
    {
      title: 'Ducks in metric units',
      inputs: { bird: 'ducks', count: 6, units: 'metric' },
      outputs: { coop: 2.7870912, run: 8.3612736, roost: null, nests: 2, feeder: 45.72 },
    },
  ],
});
