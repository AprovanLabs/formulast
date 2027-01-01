import { defineFormula, f } from 'formulast';
import { cost, costOf, M, price, unitsInput, up, waste } from '../_shared/measures';

export default defineFormula({
  title: 'Retaining wall blocks',
  summary: 'Estimates blocks, caps, base gravel, and drainage stone for a garden retaining wall.',
  about:
    'Counts courses from the exposed height plus the part buried below grade, then multiplies by the blocks in one course. The defaults follow Allan Block’s guidance: bury at least 15 cm (6 in), or 1 in per foot of height if that is more; lay a 15 cm (6 in) compacted base 60 cm (24 in) wide; and fill 30 cm (12 in) behind the wall with drainage stone. Small garden blocks often call for less, so check the maker’s instructions. Stone that fills hollow block cores is not included, and curves and steps need extra blocks.',
  tags: [
    'retaining wall',
    'garden wall',
    'landscape blocks',
    'segmental wall',
    'hardscape',
    'landscaping',
    'wall caps',
    'how many blocks for a wall',
  ],
  equation:
    'courses = ceil((exposed height + buried depth) ÷ block height)\nblocks = ceil(courses × ceil(length ÷ block width) × (1 + waste))\nbase = length × base width × base depth\ndrainage = length × wall height × drainage depth',
  sources: [
    {
      title: 'Allan Block, Retaining Wall Material Estimation Worksheet',
      url: 'https://allanblock.com/installation/commercial-installation/material-estimation-worksheet',
    },
    {
      title: 'Allan Block, basic installation guide',
      url: 'https://allanblock.com/installation/residential-installation/basic-installation',
    },
  ],
  caution:
    'Walls over about 1.2 m (4 ft), or holding up a slope, driveway, or building, usually need an engineered design and a permit.',
  inputs: {
    units: unitsInput('m, cm', 'ft, in'),
    length: M.m.need('Wall length', 0.3, 1000),
    height: M.m.need('Exposed height', 0.1, 10),
    blockWidth: M.cm.def('Block face width', 40, 16, 10, 300, { us: [4, 120] }),
    blockHeight: M.cm.def('Block height', 15, 6, 5, 200, { us: [2, 80] }),
    capWidth: M.cm.def('Cap length', 40, 16, 10, 300, { us: [4, 120] }),
    waste: waste(5),
    buried: M.cm.opt('Buried depth', 0, 200, {
      advanced: true,
      help: 'Blank uses 15 cm or one twelfth of the height, whichever is more.',
      usHelp: 'Blank uses 6 in or 1 in per foot of height, whichever is more.',
    }),
    baseWidth: M.cm.def('Base width', 60, 24, 0, 500, { advanced: true }),
    baseDepth: M.cm.def('Base depth', 15, 6, 0, 200, { advanced: true }),
    drain: M.cm.def('Drainage stone behind wall', 30, 12, 0, 300, { advanced: true }),
    density: M.density.def('Stone density', 1600, 100, 800, 3000, { advanced: true }),
    priceEach: price('Price per block'),
  },
  outputs: {
    blocks: f.integer({ label: 'Blocks needed' }),
    caps: f.integer({ label: 'Caps needed' }),
    courses: f.integer({ label: 'Courses' }),
    perCourse: f.integer({ label: 'Blocks per course' }),
    built: M.m.out('Built height including buried part', 2),
    base: M.vol.out('Base gravel', 2),
    drainage: M.vol.out('Drainage stone', 2),
    stone: M.tonnes.out('Total stone weight', 2),
    pipe: M.m.out('Drain pipe length', 1),
    note: f.text({ label: 'Height check' }),
    cost,
  },
  compute: (i) => {
    const u = i.units;
    const len = M.m.si(i.length, u);
    const h = M.m.si(i.height, u);
    const c = (v: number) => M.cm.si(v, u) / 100;
    const buried =
      i.buried === null ? Math.max(u === 'imperial' ? 0.1524 : 0.15, h / 12) : c(i.buried);
    const k = 1 + i.waste / 100;
    const courses = up((h + buried) / c(i.blockHeight));
    const perCourse = up(len / c(i.blockWidth));
    const blocks = up(courses * perCourse * k);
    const built = courses * c(i.blockHeight);
    const base = len * c(i.baseWidth) * c(i.baseDepth);
    const drainage = len * built * c(i.drain);
    return {
      blocks,
      caps: up(up(len / c(i.capWidth)) * k),
      courses,
      perCourse,
      built: M.m.show(built, u),
      base: M.vol.show(base, u),
      drainage: M.vol.show(drainage, u),
      stone: M.tonnes.show(((base + drainage) * M.density.si(i.density, u)) / 1000, u),
      pipe: i.length,
      note:
        built > 1.22
          ? 'Over 1.2 m (4 ft) in total. Get an engineered design.'
          : 'Within 1.2 m (4 ft) in total. Check local permit rules.',
      cost: costOf(i.priceEach, blocks),
    };
  },
  examples: [
    {
      title: '30 ft garden wall, 3 ft high',
      inputs: { units: 'imperial', length: 30, height: 3 },
      // 42/6 = 7 courses; 360/16 → 23; 161 × 1.05 = 169.05; caps 24.15
      // base 30 ft³; drain 105 ft³; 13500 lb
      outputs: {
        courses: 7,
        perCourse: 23,
        blocks: 170,
        caps: 25,
        built: 3.5,
        base: 1.11111,
        drainage: 3.88889,
        stone: 6.75,
      },
      tolerance: 0.0001,
    },
    {
      title: '8 m low wall',
      inputs: { length: 8, height: 0.75, waste: 0 },
      outputs: {
        courses: 6,
        perCourse: 20,
        blocks: 120,
        caps: 20,
        base: 0.72,
        drainage: 2.16,
        stone: 4.608,
      },
    },
    {
      title: 'Tall wall with large blocks',
      inputs: {
        units: 'imperial',
        length: 60,
        height: 9,
        blockWidth: 18,
        blockHeight: 8,
        waste: 0,
      },
      // 108 + 9 = 117 / 8 → 15
      outputs: {
        courses: 15,
        perCourse: 40,
        blocks: 600,
        built: 10,
        note: 'Over 1.2 m (4 ft) in total. Get an engineered design.',
      },
    },
  ],
});
