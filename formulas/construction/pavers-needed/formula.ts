import { check, defineFormula, f } from 'formulast';
import { cost, costOf, M, price, unitsInput, up, waste } from '../_shared/measures';

export default defineFormula({
  title: 'Pavers needed',
  summary: 'Estimates pavers, base gravel, bedding sand, and edging for a patio or path.',
  about:
    'Counts pavers by area and adds waste; use 5% for a straight pattern and 10% or more for diagonal or herringbone layouts. Concrete pavers are usually sold by their nominal size, which already includes the joint. Layer depths follow industry guidance for interlocking concrete pavers on well-drained soil: at least 10 cm (4 in) of compacted base under patios, 15 cm (6 in) under driveways, and 2.5 cm (1 in) of bedding sand. The base extends past each open edge by its own thickness. Weights use typical densities, so ask your supplier. Joint sand is not included.',
  tags: [
    'pavers',
    'patio',
    'block paving',
    'paving stones',
    'hardscape',
    'paver base',
    'walkway',
    'landscaping',
    'how many pavers do i need',
  ],
  equation:
    'pavers = ceil(area × (1 + waste) ÷ (paver length × width))\nbase = (area + open edge × base depth) × base depth\nsand = area × sand depth',
  sources: [
    {
      title: 'CMHA PAV-TEC-002, Construction of Interlocking Concrete Pavements',
      url: 'https://www.cmha.org/resource/pav-tec-002/',
    },
    {
      title: 'CMHA PAV-TEC-003, Edge Restraints for Interlocking Concrete Pavements',
      url: 'https://www.cmha.org/resource/pav-tec-003/',
    },
  ],
  inputs: {
    units: unitsInput('m, cm', 'ft, in'),
    length: M.m.need('Patio length', 0.1, 1000),
    width: M.m.need('Patio width', 0.1, 1000),
    paverLength: M.cm.def('Paver length', 20, 8, 5, 300, { us: [2, 120] }),
    paverWidth: M.cm.def('Paver width', 10, 4, 5, 300, { us: [2, 120] }),
    waste: waste(10),
    base: M.cm.def('Compacted base depth', 10, 4, 0, 100, {
      help: 'At least 10 cm for patios and 15 cm for driveways; more on wet or freezing ground.',
      usHelp: 'At least 4 in for patios and 6 in for driveways; more on wet or freezing ground.',
    }),
    against: M.m.def('Edge against a wall', 0, 0, 0, 4000, {
      help: 'Length of the perimeter that needs no edging.',
    }),
    sand: M.cm.def('Bedding sand depth', 2.5, 1, 0, 20, { advanced: true }),
    baseDensity: M.density.def('Compacted base density', 2100, 130, 1000, 3000, {
      advanced: true,
      help: 'Typical for compacted crushed stone with fines.',
    }),
    sandDensity: M.density.def('Sand density', 1600, 100, 1000, 2500, { advanced: true }),
    priceEach: price('Price per paver'),
  },
  outputs: {
    pavers: f.integer({ label: 'Pavers needed' }),
    baseVolume: M.vol.out('Base gravel, compacted', 2),
    baseWeight: M.tonnes.out('Base gravel weight', 2),
    sandVolume: M.vol.out('Bedding sand', 2),
    sandWeight: M.tonnes.out('Bedding sand weight', 2),
    edging: M.m.out('Edging length', 1),
    area: M.area.out('Area', 1),
    cost,
  },
  compute: (i) => {
    const u = i.units;
    const l = M.m.si(i.length, u);
    const w = M.m.si(i.width, u);
    const area = l * w;
    const against = M.m.si(i.against, u);
    check(
      against <= 2 * (l + w) + 1e-9,
      'The edge against a wall is longer than the perimeter.',
      'against',
    );
    const edge = Math.max(0, 2 * (l + w) - against);
    const one = (M.cm.si(i.paverLength, u) * M.cm.si(i.paverWidth, u)) / 1e4;
    const pavers = up((area * (1 + i.waste / 100)) / one);
    const d = M.cm.si(i.base, u) / 100;
    const base = (area + edge * d) * d;
    const sand = (area * M.cm.si(i.sand, u)) / 100;
    return {
      pavers,
      baseVolume: M.vol.show(base, u),
      baseWeight: M.tonnes.show((base * M.density.si(i.baseDensity, u)) / 1000, u),
      sandVolume: M.vol.show(sand, u),
      sandWeight: M.tonnes.show((sand * M.density.si(i.sandDensity, u)) / 1000, u),
      edging: M.m.show(edge, u),
      area: M.area.show(area, u),
      cost: costOf(i.priceEach, pavers),
    };
  },
  examples: [
    {
      title: '16 × 12 ft patio against the house',
      inputs: { units: 'imperial', length: 16, width: 12, against: 16, priceEach: 0.8 },
      // 192 × 4.5 × 1.1 = 950.4; base (192 + 40/3)/3 = 68.444 ft³; sand 16 ft³
      outputs: {
        pavers: 951,
        baseVolume: 2.53498,
        baseWeight: 4.44889,
        sandVolume: 0.592593,
        sandWeight: 0.8,
        edging: 40,
        cost: 760.8,
      },
      tolerance: 0.0001,
    },
    {
      title: '6 × 4 m patio',
      inputs: { length: 6, width: 4, waste: 5 },
      outputs: { pavers: 1260, baseVolume: 2.6, baseWeight: 5.46, sandVolume: 0.6, edging: 20 },
    },
    {
      title: 'Driveway with large slabs',
      inputs: { length: 10, width: 3, paverLength: 60, paverWidth: 40, base: 15, waste: 0 },
      outputs: { pavers: 125, baseVolume: 5.085, sandWeight: 1.2 },
    },
  ],
  refusals: [{ inputs: { length: 2, width: 2, against: 9 }, message: 'perimeter' }],
});
