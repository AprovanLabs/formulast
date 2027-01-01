import { defineFormula, f } from 'formulast';
import { ceil, len, lenOut, num, out, units, us } from '../_shared/fields';

const vol = (label: string) => out(label, 'm³', { decimals: 2, follows: us('yd³') });

export default defineFormula({
  title: 'Excavation volume',
  summary: 'Finds the volume of a pit or trench with sloped sides and the truckloads to haul it.',
  about:
    'Start from the bottom of the dig and let the sides slope outward. The prismoidal formula gives the exact volume of a pit whose four sides share one slope. For a trench, only the long sides slope and the ends are taken as vertical. Soil loosens when dug: swell is typically 10 to 15% for sand and gravel, 20 to 30% for common earth, and 30 to 40% for clay. Truck capacity is in loose measure. Safe side slopes depend on the soil and on local excavation rules.',
  tags: [
    'excavation',
    'trench volume',
    'cut volume',
    'prismoidal formula',
    'swell factor',
    'truckloads',
    'earthwork',
    'how much dirt to dig out',
  ],
  equation:
    'pit: V = (D/6) × (A bottom + 4 A middle + A top)\ntrench: V = L × D × (W + z D)\ntop size = bottom size + 2 z D\nloose = bank × (1 + swell)\nloads = ⌈loose ÷ truck capacity⌉',
  sources: [
    { title: 'Caterpillar Performance Handbook, material swell factors' },
    {
      title: 'OSHA 29 CFR 1926 Subpart P, Appendix B, sloping and benching',
      url: 'https://www.osha.gov/laws-regs/regulations/standardnumber/1926/1926SubpartPAppB',
    },
  ],
  caution:
    'Trenches and pits can collapse without warning. Follow excavation safety rules for sloping, shoring, and access.',
  inputs: {
    units,
    kind: f.choice({
      label: 'Dig',
      options: { pit: 'Pit, sloped on four sides', trench: 'Trench, sloped on two sides' },
      default: 'pit',
    }),
    length: len('Bottom length', 0.01, 1e5),
    width: len('Bottom width', 0.01, 1e4),
    depth: len('Depth', 0.01, 500),
    slope: num('Side slope, horizontal per vertical', '', 0, 10, {
      default: 1,
      step: 0.25,
      help: '0 for vertical sides, 1.5 for 1½ across per 1 down.',
    }),
    swell: f.percent({ label: 'Swell', min: 0, max: 100, default: 25 }),
    truck: num('Truck capacity, loose', 'm³', 0.1, 1000, {
      default: 10,
      follows: us('yd³', { default: 12 }),
    }),
  },
  outputs: {
    bank: vol('Volume in place (bank)'),
    loose: vol('Loose volume to haul'),
    loads: f.integer({ label: 'Truckloads' }),
    topLength: lenOut('Top length', 2),
    topWidth: lenOut('Top width', 2),
    footprint: out('Top area', 'm²', { decimals: 2, follows: us('ft²') }),
  },
  compute: ({ units: u, kind, length, width, depth, slope, swell, truck }) => {
    const k = u === 'us' ? 1 / 27 : 1;
    const zl = kind === 'pit' ? slope : 0;
    const area = (h: number) => (length + 2 * zl * h) * (width + 2 * slope * h);
    const bank = (depth / 6) * (area(0) + 4 * area(depth / 2) + area(depth)) * k;
    const loose = bank * (1 + swell / 100);
    return {
      bank,
      loose,
      loads: ceil(loose / truck),
      topLength: length + 2 * zl * depth,
      topWidth: width + 2 * slope * depth,
      footprint: area(depth),
    };
  },
  examples: [
    {
      title: 'Basement pit with 1:1 sides',
      inputs: { length: 12, width: 8, depth: 3 },
      outputs: { bank: 504.0, loose: 630.0, loads: 63.0, topLength: 18 },
    },
    {
      title: 'Utility trench in feet',
      inputs: {
        units: 'us',
        kind: 'trench',
        length: 270,
        width: 3,
        depth: 6,
        slope: 1.5,
        swell: 30,
      },
      outputs: { bank: 720, loose: 936, loads: 78, topWidth: 21 },
    },
    {
      title: 'Vertical-sided hole',
      inputs: { length: 5, width: 4, depth: 2, slope: 0, swell: 0 },
      outputs: { bank: 40, loads: 4 },
    },
  ],
});
