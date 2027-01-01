import { check, defineFormula, f } from 'formulast';
import { cost, costOf, M, price, unitsInput, up, waste } from '../_shared/measures';

export default defineFormula({
  title: 'Wall framing',
  summary:
    'Estimates the studs, plates, and headers needed to frame a wall with doors and windows.',
  about:
    'Lays out studs at a fixed spacing and adds one to close the end of the wall. Each door and window gets a king stud and a jack stud on both sides, and each corner or wall junction gets two extra studs. Studs that fall inside an opening stay in the count, since they supply the short cripples above and below it. Plates are one bottom and two top by default. Headers span the rough opening plus one jack stud on each side and are counted as two plies. This is a materials estimate only.',
  tags: [
    'studs',
    'framing',
    'stud wall',
    'lumber',
    'carpentry',
    'header',
    'top plate',
    'renovation',
    'how many studs do i need',
  ],
  equation:
    'studs = ceil(length ÷ spacing) + 1 + 4 × openings + 2 × corners\nplates = length × number of plates\nheader = opening width + 2 × stud thickness',
  caution:
    'Header size, stud spacing, and bracing depend on loads and local code. Check span tables or ask an engineer before framing a load-bearing wall.',
  inputs: {
    units: unitsInput('m, mm', 'ft, in'),
    length: M.m.need('Wall length', 0.3, 300),
    height: M.m.def('Wall height', 2.4, 8, 0.5, 10),
    spacing: M.mm.def('Stud spacing on center', 400, 16, 200, 1000, { us: [8, 40] }),
    doors: f.integer({ label: 'Doors', min: 0, max: 50, default: 0 }),
    windows: f.integer({ label: 'Windows', min: 0, max: 100, default: 0 }),
    corners: f.integer({
      label: 'Corners and wall junctions',
      min: 0,
      max: 50,
      default: 0,
      help: 'Each adds two studs.',
    }),
    doorWidth: M.mm.def('Door rough opening width', 900, 38, 300, 6000, { advanced: true }),
    windowWidth: M.mm.def('Window rough opening width', 900, 36, 200, 6000, { advanced: true }),
    plates: f.integer({
      label: 'Plates (top and bottom)',
      min: 1,
      max: 6,
      default: 3,
      advanced: true,
    }),
    plies: f.integer({ label: 'Plies per header', min: 1, max: 4, default: 2, advanced: true }),
    thick: M.mm.def('Stud thickness', 38, 1.5, 20, 150, { advanced: true }),
    stock: M.m.def('Length of plate stock', 4.8, 16, 1, 12, { advanced: true }),
    waste: waste(10),
    priceEach: price('Price per stud'),
  },
  outputs: {
    studs: f.integer({ label: 'Studs to buy' }),
    exact: f.integer({ label: 'Studs before waste' }),
    layout: f.integer({ label: 'Studs on layout' }),
    extra: f.integer({ label: 'Studs for openings and corners' }),
    plateLength: M.m.out('Plate lumber', 1),
    plateBoards: f.integer({ label: 'Boards for plates' }),
    headers: f.integer({ label: 'Headers' }),
    doorHeader: M.mm.outOpt('Door header length', 0, { decimals: 1 }),
    windowHeader: M.mm.outOpt('Window header length', 0, { decimals: 1 }),
    headerLumber: M.m.out('Header lumber', 1),
    area: M.area.out('Wall area, one side', 1),
    cost,
  },
  compute: (i) => {
    const u = i.units;
    const len = M.m.si(i.length, u);
    const m = (v: number) => M.mm.si(v, u) / 1000;
    const t = m(i.thick);
    const door = m(i.doorWidth);
    const win = m(i.windowWidth);
    const openings = i.doors + i.windows;
    check(
      i.doors * door + i.windows * win + openings * 4 * t <= len + 1e-9,
      'The openings and their studs are wider than the wall.',
      i.doors ? 'doors' : 'windows',
    );
    const k = 1 + i.waste / 100;
    const layout = up(len / m(i.spacing)) + 1;
    const extra = 4 * openings + 2 * i.corners;
    const studs = up((layout + extra) * k);
    const plate = len * i.plates * k;
    const header = (i.doors * (door + 2 * t) + i.windows * (win + 2 * t)) * i.plies;
    return {
      studs,
      exact: layout + extra,
      layout,
      extra,
      plateLength: M.m.show(plate, u),
      plateBoards: up(plate / M.m.si(i.stock, u)),
      headers: openings,
      doorHeader: i.doors ? M.mm.show((door + 2 * t) * 1000, u) : null,
      windowHeader: i.windows ? M.mm.show((win + 2 * t) * 1000, u) : null,
      headerLumber: M.m.show(header, u),
      area: M.area.show(len * M.m.si(i.height, u), u),
      cost: costOf(i.priceEach, studs),
    };
  },
  examples: [
    {
      title: '20 ft wall with a door and a window',
      inputs: { units: 'imperial', length: 20, doors: 1, windows: 1, corners: 2 },
      // 16 + 8 + 4 = 28 → 30.8; plates 66; headers (41 + 39) × 2 = 160 in
      outputs: {
        layout: 16,
        exact: 28,
        studs: 31,
        plateLength: 66,
        plateBoards: 5,
        doorHeader: 41,
        windowHeader: 39,
        headerLumber: 13.33333,
        area: 160,
      },
      tolerance: 0.0001,
    },
    {
      title: '5 m partition at 600 mm centers',
      inputs: { length: 5, spacing: 600, plates: 2, waste: 0 },
      outputs: { studs: 10, plateLength: 10, plateBoards: 3, headers: 0, doorHeader: null },
    },
    {
      title: '6 m wall with two windows',
      inputs: { length: 6, windows: 2, windowWidth: 1200, waste: 0 },
      outputs: { studs: 24, windowHeader: 1276, headerLumber: 5.104 },
    },
  ],
  refusals: [{ inputs: { length: 2, doors: 3 }, message: 'wider than the wall' }],
});
