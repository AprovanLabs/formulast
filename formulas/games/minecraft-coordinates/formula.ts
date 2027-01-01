import { check, clamp, defineFormula, f } from 'formulast';

const EDGE = 30000000;
const coord = (label: string) => f.number({ label, min: -EDGE, max: EDGE, grouping: false });
const block = (label: string) => f.integer({ label, grouping: false });

export default defineFormula({
  title: 'Minecraft portal coordinates',
  summary: 'Converts coordinates between the Overworld and the Nether to link portals.',
  about:
    'One block traveled horizontally in the Nether equals eight in the Overworld, which makes the Nether a shortcut between distant bases. To link two portals reliably, build the second one at the converted coordinates. Height stays the same. Going into the Nether, the game rounds down, so −1 ÷ 8 becomes −1. On arrival the game looks for the nearest existing portal inside a square around that point, 16 blocks out in the Nether and 128 in the Overworld in Java Edition or 128 in both in Bedrock Edition, and creates a new one if it finds none. Results are held inside the default world border.',
  tags: [
    'minecraft',
    'nether portal',
    'nether coordinates',
    'overworld',
    'portal linking',
    'nether hub',
    'where to build nether portal',
  ],
  equation:
    'Overworld → Nether: (floor(X ÷ 8), Y, floor(Z ÷ 8))\nNether → Overworld: (floor(X × 8), Y, floor(Z × 8))',
  sources: [
    {
      title: 'Minecraft Wiki, Nether portal: coordinate conversion and portal search',
      url: 'https://minecraft.wiki/w/Nether_portal',
    },
  ],
  inputs: {
    from: f.choice({
      label: 'Convert',
      default: 'overworld',
      options: { overworld: 'Overworld to Nether', nether: 'Nether to Overworld' },
    }),
    x: coord('X'),
    y: f.optional(
      f.number({ label: 'Y (height)', min: -64, max: 320, help: 'Unchanged by the conversion.' }),
    ),
    z: coord('Z'),
    edition: f.choice({
      label: 'Edition',
      default: 'java',
      options: { java: 'Java', bedrock: 'Bedrock' },
    }),
    toX: f.optional(
      f.number({
        label: 'Destination X',
        min: -EDGE,
        max: EDGE,
        grouping: false,
        advanced: true,
        help: 'A second place in the same dimension, to measure the trip.',
      }),
    ),
    toZ: f.optional(
      f.number({
        label: 'Destination Z',
        min: -EDGE,
        max: EDGE,
        grouping: false,
        advanced: true,
      }),
    ),
  },
  outputs: {
    target: f.text({
      label: 'Nether coordinates',
      follows: { from: { nether: { label: 'Overworld coordinates' } } },
    }),
    targetX: block('X'),
    targetY: f.optional(block('Y')),
    targetZ: block('Z'),
    radius: f.integer({
      label: 'Portal search radius',
      unit: 'blocks',
      help: 'How far along X and Z the game looks for an existing portal.',
    }),
    searchX: f.text({ label: 'Search range on X' }),
    searchZ: f.text({ label: 'Search range on Z' }),
    other: f.optional(f.text({ label: 'Converted destination' })),
    overworldTrip: f.optional(
      f.number({ label: 'Trip through the Overworld', unit: 'blocks', decimals: 0 }),
    ),
    netherTrip: f.optional(
      f.number({ label: 'Trip through the Nether', unit: 'blocks', decimals: 0 }),
    ),
  },
  compute: ({ from, x, y, z, edition, toX, toZ }) => {
    check(
      (toX === null) === (toZ === null),
      'Enter both destination coordinates, or neither.',
      toX === null ? 'toX' : 'toZ',
    );
    const down = from === 'overworld';
    const convert = (v: number) => clamp(Math.floor(down ? v / 8 : v * 8), -29999984, 29999983) + 0;
    const targetY = y === null ? null : Math.floor(y);
    const show = (a: number, b: number) =>
      targetY === null ? `X ${a}, Z ${b}` : `${a} ${targetY} ${b}`;
    const targetX = convert(x);
    const targetZ = convert(z);
    const radius = down && edition === 'java' ? 16 : 128;
    const range = (v: number) => `${v - radius} to ${v + radius}`;
    const trip = toX === null || toZ === null ? null : Math.hypot(toX - x, toZ - z);
    return {
      target: show(targetX, targetZ),
      targetX,
      targetY,
      targetZ,
      radius,
      searchX: range(targetX),
      searchZ: range(targetZ),
      other: toX === null || toZ === null ? null : show(convert(toX), convert(toZ)),
      overworldTrip: trip === null ? null : down ? trip : trip * 8,
      netherTrip: trip === null ? null : down ? trip / 8 : trip,
    };
  },
  examples: [
    {
      title: 'Base portal into the Nether',
      inputs: { x: 1250, y: 68, z: -430 },
      outputs: { target: '156 68 -54', targetX: 156, targetZ: -54, searchX: '140 to 172' },
    },
    {
      title: 'Back to the Overworld',
      inputs: { from: 'nether', x: 300, z: -75 },
      outputs: { target: 'X 2400, Z -600', radius: 128 },
    },
    {
      title: 'Trip between two bases',
      inputs: { x: 0, z: 0, toX: 2400, toZ: 3200 },
      outputs: { other: 'X 300, Z 400', overworldTrip: 4000, netherTrip: 500 },
    },
    {
      title: 'Bedrock Edition with decimals',
      inputs: { x: -0.5, z: 239.9, edition: 'bedrock' },
      outputs: { targetX: -1, targetZ: 29, radius: 128 },
    },
    {
      title: 'Held at the world border',
      inputs: { from: 'nether', x: 4000000, z: -4000000 },
      outputs: { targetX: 29999983, targetZ: -29999984 },
    },
  ],
  refusals: [{ inputs: { x: 0, z: 0, toX: 10 }, message: 'both destination' }],
});
