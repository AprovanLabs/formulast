import { check, defineFormula, f } from 'formulast';
import { byUnits, down, unitsInput, up } from '../_shared/units';

const u = byUnits('us');
const d = (
  label: string,
  m: number,
  ft: number,
  o: { min?: number; max?: number; help?: string; advanced?: boolean } = {},
) => u.preset(label, ['m', m], ['ft', ft], { max: 100, ...o });

export default defineFormula({
  title: 'Warehouse storage capacity',
  summary:
    'Estimates how many pallet positions fit in a warehouse from its size, racking, and aisles.',
  about:
    'This gives an early estimate of pallet capacity for a rectangular building. Space for docks, offices, and staging comes off the length. Racks run along the remaining length in back-to-back pairs that share aisles, with one extra single row if the leftover width allows. Levels are counted from the clear height, including the floor level. Columns, cross aisles, and fire exits usually take some positions away, and most warehouses work best below full occupancy, so a practical figure is shown too. For floor stacking, set the beam allowance to zero.',
  tags: [
    'warehouse capacity',
    'pallet positions',
    'storage capacity',
    'racking layout',
    'warehouse space',
    'pallets in a warehouse',
    'selective racking',
  ],
  equation:
    'pair width = 2 × pallet depth + flue + aisle\nlevels = floor(clear height ÷ (load height + vertical clearance))\npositions = rows × positions per row × levels',
  inputs: {
    units: unitsInput('us', 'm', 'ft'),
    length: u.size('Building length', 'm', 'ft', 5, 10000, 'Racks run in this direction.'),
    width: u.size('Building width', 'm', 'ft', 5, 10000),
    clear: u.size(
      'Clear height',
      'm',
      'ft',
      2,
      200,
      'Height available for storage, below sprinklers and lights.',
    ),
    other: f.percent({
      label: 'Space for docks, offices, and staging',
      min: 0,
      max: 90,
      default: 20,
    }),
    aisle: d('Aisle width', 3.5, 12, {
      min: 0.5,
      help: 'Depends on the lift truck. Reach trucks need less than counterbalance forklifts.',
    }),
    depth: d('Pallet depth into the rack', 1.2, 4, { min: 0.3, max: 20 }),
    face: d('Pallet width along the aisle', 1, 3.5, { min: 0.3, max: 20 }),
    load: d('Loaded pallet height', 1.5, 5, { min: 0.3, max: 30 }),
    maxLevels: f.optional(
      f.integer({
        label: 'Most levels',
        min: 1,
        max: 50,
        help: 'Optional limit from the racking or lift height.',
      }),
    ),
    need: f.optional(
      f.integer({
        label: 'Positions you need',
        min: 1,
        max: 10000000,
        help: 'Optional. Compares your need with the capacity.',
      }),
    ),
    gap: d('Side gap per pallet', 0.2, 0.5, {
      max: 10,
      advanced: true,
      help: 'Clearance and a share of the uprights.',
    }),
    flue: d('Flue between back-to-back rows', 0.3, 1, { max: 10, advanced: true }),
    beam: d('Vertical clearance per level', 0.3, 1, {
      max: 10,
      advanced: true,
      help: 'Beam thickness plus lift-off room.',
    }),
    target: f.percent({
      label: 'Practical occupancy',
      min: 10,
      max: 100,
      default: 85,
      advanced: true,
    }),
  },
  outputs: {
    positions: f.integer({ label: 'Pallet positions' }),
    usable: f.integer({ label: 'Positions at practical occupancy' }),
    rows: f.integer({ label: 'Rack rows' }),
    perRow: f.integer({ label: 'Positions per row on each level' }),
    levels: f.integer({ label: 'Levels' }),
    floorUsed: f.percent({ label: 'Floor under pallets', decimals: 1 }),
    density: u.out('Floor area per position', 'm²', 'ft²', 2),
    spare: f.optional(
      f.integer({ label: 'Spare positions', help: 'Negative when you are short.' }),
    ),
    areaNeeded: f.optional(
      u.out('Building area for your need', 'm²', 'ft²', 0, 'Scaled at the same density.'),
    ),
  },
  compute: (i) => {
    const run = i.length * (1 - i.other / 100);
    const pair = 2 * i.depth + i.flue + i.aisle;
    const pairs = down(i.width / pair);
    const rows = 2 * pairs + (i.width - pairs * pair >= i.depth + i.aisle - 1e-9 ? 1 : 0);
    check(rows > 0, 'The building is too narrow for one rack row and an aisle.', 'width');
    const perRow = down(run / (i.face + i.gap));
    check(perRow > 0, 'No room is left for racking along the length.', 'length');
    const levels = Math.min(down(i.clear / (i.load + i.beam)), i.maxLevels ?? Infinity);
    check(levels > 0, 'The clear height is too low for one level.', 'clear');
    const positions = rows * perRow * levels;
    const usable = down((positions * i.target) / 100);
    const area = i.length * i.width;
    return {
      positions,
      usable,
      rows,
      perRow,
      levels,
      floorUsed: (100 * rows * perRow * i.depth * i.face) / area,
      density: area / positions,
      spare: i.need === null ? null : usable - i.need,
      areaNeeded: i.need === null || usable === 0 ? null : up((i.need * area) / usable),
    };
  },
  examples: [
    {
      title: 'Mid-size distribution building',
      inputs: { length: 200, width: 150, clear: 24 },
      outputs: {
        positions: 2240,
        rows: 14,
        perRow: 40,
        levels: 4,
        usable: 1904,
        floorUsed: 26.13333333,
      },
    },
    {
      title: 'Metric warehouse with narrow aisles',
      inputs: {
        units: 'metric',
        length: 80,
        width: 50,
        clear: 10,
        other: 25,
        aisle: 3,
        face: 0.8,
        flue: 0.2,
        need: 4000,
      },
      outputs: { positions: 5100, rows: 17, perRow: 60, levels: 5, usable: 4335, spare: 335 },
    },
    {
      title: 'Capped at three levels',
      inputs: { length: 100, width: 60, clear: 20, other: 10, maxLevels: 3 },
      outputs: { positions: 330, rows: 5, perRow: 22, levels: 3, usable: 280 },
    },
  ],
  refusals: [{ inputs: { length: 100, width: 10, clear: 20 }, message: 'too narrow' }],
});
