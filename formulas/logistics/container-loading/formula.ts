import { check, defineFormula, f } from 'formulast';
import { bestLayout, type Layout, layoutFields, layoutRows } from '../_shared/layout';
import { byUnits, conv, down, unitsInput, up } from '../_shared/units';

const u = byUnits('metric');
// inside length, width, height, door width, door height in cm; payload in kg
const BOXES: Record<string, number[]> = {
  gp20: [590, 235.2, 239.5, 234, 229.2, 28130],
  gp40: [1203.2, 235.2, 239.5, 234, 229.2, 28750],
  hc40: [1203.2, 235, 270, 234, 259.7, 28600],
};
const custom = { container: 'custom' };

export default defineFormula({
  title: 'Container loading',
  summary:
    'Estimates how many identical cartons or pallets fit in a shipping container or trailer.',
  about:
    'Use this to size an order or compare container types. Every item is the same size and is stacked in even layers. On each layer items form one grid or two blocks turned at right angles, and items must pass through the door. The count stops at the payload limit. Standard sizes are sample figures published by Hapag-Lloyd; real containers differ slightly by builder, and road rules often cap weight below the container’s own limit. Leave some room for dunnage and handling, since a load packed to the last centimeter is hard to achieve.',
  tags: [
    'container loading',
    'how many boxes fit in container',
    'container capacity',
    '40ft container',
    '20ft container',
    'high cube',
    'pallets per container',
    'load planning',
    'trailer capacity',
  ],
  equation:
    'items = min(items per layer × layers, floor(payload ÷ item weight))\nlayers = floor(inside height ÷ item height)',
  sources: [
    {
      title: 'Hapag-Lloyd: 20′ standard container',
      url: 'https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/20-standard.html',
    },
    {
      title: 'Hapag-Lloyd: 40′ standard container',
      url: 'https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/40-standard.html',
    },
    {
      title: 'Hapag-Lloyd: 40′ high cube container',
      url: 'https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/40-standard-high-cube.html',
    },
  ],
  inputs: {
    container: f.choice({
      label: 'Container',
      default: 'gp20',
      options: {
        gp20: '20 ft standard',
        gp40: '40 ft standard',
        hc40: '40 ft high cube',
        custom: 'Custom container or trailer',
      },
    }),
    units: unitsInput('metric'),
    boxLength: u.preset('Inside length', ['cm', 1360], ['in', 630], {
      min: 20,
      max: 5000,
      when: custom,
    }),
    boxWidth: u.preset('Inside width', ['cm', 245], ['in', 100], {
      min: 20,
      max: 1000,
      when: custom,
    }),
    boxHeight: u.preset('Inside height', ['cm', 270], ['in', 110], {
      min: 20,
      max: 1000,
      when: custom,
    }),
    boxPayload: u.preset('Payload', ['kg', 24000], ['lb', 44000], {
      min: 1,
      max: 100000,
      when: custom,
    }),
    length: u.size('Item length', 'cm', 'in', 2, 3000),
    width: u.size('Item width', 'cm', 'in', 2, 3000),
    height: u.size('Item height', 'cm', 'in', 2, 3000),
    weight: u.size('Item weight', 'kg', 'lb', 0.01, 100000),
    facing: f.choice({
      label: 'Orientation',
      default: 'upright',
      options: { upright: 'Keep upright', any: 'Any side up', fixed: 'Fixed as entered' },
    }),
    maxLayers: f.optional(
      f.integer({
        label: 'Most layers allowed',
        min: 1,
        max: 1000,
        help: 'Enter 1 for pallets that can’t be stacked.',
      }),
    ),
    quantity: f.optional(
      f.integer({
        label: 'Items to ship',
        min: 1,
        max: 10000000,
        help: 'Optional. Adds the number of containers needed.',
      }),
    ),
    payload: f.optional(
      u.size(
        'Your own weight limit',
        'kg',
        'lb',
        1,
        100000,
        'Optional. Use for road limits below the container’s payload.',
      ),
    ),
  },
  outputs: {
    perContainer: f.integer({ label: 'Items per container' }),
    perLayer: f.integer({ label: 'Items per layer' }),
    layers: f.integer({ label: 'Layers' }),
    limit: f.text({ label: 'Limited by' }),
    cargo: u.out('Cargo weight', 'kg', 'lb', 0),
    used: f.percent({ label: 'Volume used', decimals: 1 }),
    weightUsed: f.percent({ label: 'Payload used', decimals: 1 }),
    stack: u.out('Height of each layer', 'cm', 'in', 1),
    containers: f.optional(f.integer({ label: 'Containers needed' })),
    lastLoad: f.optional(f.integer({ label: 'Items in the last container' })),
    ...layoutFields('metric'),
  },
  compute: (i) => {
    const c = conv(i.units);
    const [L, W, H, doorW, doorH, rated] = BOXES[i.container] ?? [
      c.cm(i.boxLength),
      c.cm(i.boxWidth),
      c.cm(i.boxHeight),
      c.cm(i.boxWidth),
      c.cm(i.boxHeight),
      c.kg(i.boxPayload),
    ];
    const cap = i.payload === null ? rated : Math.min(rated, c.kg(i.payload));
    const [l, w, h, m] = [c.cm(i.length), c.cm(i.width), c.cm(i.height), c.kg(i.weight)];
    const ways =
      i.facing === 'any'
        ? [
            [l, w, h],
            [l, h, w],
            [w, h, l],
          ]
        : [[l, w, h]];
    let best: { layout: Layout; layers: number; full: number; h: number } | null = null;
    for (const [a, b, z] of ways) {
      if (z > doorH + 1e-9 || (i.facing === 'fixed' ? b : Math.min(a, b)) > doorW + 1e-9) continue;
      const layout = bestLayout(L, W, a, b, i.facing !== 'fixed');
      const full = down(H / z);
      const layers = Math.min(full, i.maxLayers ?? Infinity);
      if (
        layout.count &&
        layers &&
        (!best || layout.count * layers > best.layout.count * best.layers)
      )
        best = { layout, layers, full, h: z };
    }
    check(best, 'This item doesn’t fit through the door or inside the container.', 'length');
    const { layout, layers, full } = best!;
    const byWeight = down(cap / m);
    check(byWeight > 0, 'One item is heavier than the weight limit.', 'weight');
    const room = layout.count * layers;
    const n = Math.min(room, byWeight);
    const containers = i.quantity === null ? null : up(i.quantity / n);
    return {
      perContainer: n,
      perLayer: layout.count,
      layers: Math.ceil(n / layout.count),
      limit: byWeight < room ? 'Weight' : layers < full ? 'Layer limit' : 'Space',
      cargo: c.mass(n * m),
      used: (100 * n * l * w * h) / (L * W * H),
      weightUsed: (100 * n * m) / cap,
      stack: c.len(best!.h),
      containers,
      lastLoad: i.quantity === null ? null : i.quantity - (containers! - 1) * n,
      floorLength: c.len(L),
      floorWidth: c.len(W),
      layout: layoutRows(layout, c.len),
    };
  },
  examples: [
    {
      title: 'Cartons in a 20 ft container',
      inputs: { length: 60, width: 40, height: 40, weight: 18, quantity: 1000 },
      outputs: {
        perContainer: 255,
        perLayer: 51,
        layers: 5,
        cargo: 4590,
        used: 73.65743084,
        containers: 4,
        lastLoad: 235,
      },
    },
    {
      title: 'Euro pallets in a 40 ft container',
      inputs: { container: 'gp40', length: 120, width: 80, height: 150, weight: 600, maxLayers: 1 },
      outputs: { perContainer: 25, perLayer: 25, layers: 1, cargo: 15000, used: 53.11556951 },
    },
    {
      title: 'Any side up in a high cube',
      inputs: { container: 'hc40', length: 55, width: 38, height: 32, weight: 12, facing: 'any' },
      outputs: { perContainer: 1071, perLayer: 153, layers: 7, cargo: 12852, used: 93.82450581 },
    },
    {
      title: 'Heavy goods under a road limit',
      inputs: { length: 50, width: 50, height: 50, weight: 150, payload: 21000 },
      outputs: { perContainer: 140, perLayer: 44, layers: 4, cargo: 21000, limit: 'Weight' },
    },
    {
      title: 'Pallets in a 53 ft trailer',
      inputs: {
        container: 'custom',
        units: 'us',
        length: 48,
        width: 40,
        height: 60,
        weight: 1000,
        facing: 'fixed',
      },
      outputs: { perContainer: 26, perLayer: 26, layers: 1, cargo: 26000, used: 43.22077922 },
    },
  ],
  refusals: [{ inputs: { length: 120, width: 80, height: 235, weight: 500 }, message: 'door' }],
});
