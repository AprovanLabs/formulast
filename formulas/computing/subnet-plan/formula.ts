import { check, defineFormula, f, formatNumber, refuse, sum } from 'formulast';
import {
  type Block,
  cidr,
  cover,
  edgesIn,
  gaps,
  merge,
  place,
  prefixOf,
  readBlock,
  show,
  sizeFor,
  usableIn,
} from './vlsm';

const MOST_FREE = 500;
const count = (n: number) => formatNumber(n, { decimals: 0 });

const many = Array.from({ length: 64 }, (_, i) => ({
  name: `Segment ${i + 1}`,
  hosts: 2 + ((i * 7919) % 5000),
}));

export default defineFormula({
  title: 'Subnet plan',
  summary: 'Divides one IPv4 block into the smallest subnets that fit each group of hosts.',
  about:
    'Variable-length subnet masking (VLSM) gives each network the smallest block that holds its hosts, plus any growth you allow. By default the largest subnets go first, each at the lowest free aligned address. That packing succeeds whenever any arrangement fits and leaves the free space in one piece. Equal sizes keep the order you listed. Placing in listed order can leave gaps and may fail around blocks in use. Standard subnets reserve the network and broadcast addresses and stop at /30. The point-to-point option uses /31 links for two hosts, with no growth added. The cloud option reserves the first four addresses and the last, with /28 as the smallest subnet. Count the gateway among your hosts. List blocks already in use to plan around them.',
  tags: [
    'vlsm',
    'subnetting',
    'cidr',
    'ip address plan',
    'subnet mask',
    'networking',
    'vpc',
    'how to split a subnet',
    'what subnet size do i need',
  ],
  equation:
    'needed = ⌈hosts × (1 + growth)⌉\naddresses = smallest 2^n with usable ≥ needed\nusable = addresses − reserved (2 standard, 0 for /31, 5 cloud)\nprefix = 32 − n',
  sources: [
    {
      title: 'RFC 4632, Classless Inter-domain Routing',
      url: 'https://www.rfc-editor.org/rfc/rfc4632',
    },
    {
      title: 'RFC 3021, Using 31-Bit Prefixes on IPv4 Point-to-Point Links',
      url: 'https://www.rfc-editor.org/rfc/rfc3021',
    },
    {
      title: 'AWS, Subnet CIDR blocks (reserved addresses)',
      url: 'https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html',
    },
  ],
  inputs: {
    block: f.text({
      label: 'Address block',
      maxLength: 32,
      help: 'The IPv4 range to divide, such as 10.20.0.0/22.',
    }),
    needs: f.table({
      label: 'Subnets needed',
      min: 1,
      max: 64,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40 }),
        hosts: f.integer({ label: 'Hosts', min: 1, max: 1e9 }),
      },
    }),
    growth: f.percent({
      label: 'Room for growth',
      min: 0,
      max: 1000,
      default: 0,
      help: 'Added to every host count before sizing.',
    }),
    rule: f.choice({
      label: 'Addressing rule',
      options: {
        standard: 'Standard (2 reserved)',
        links: 'Allow /31 point-to-point links',
        cloud: 'Cloud VPC (5 reserved)',
      },
      default: 'standard',
    }),
    order: f.choice({
      label: 'Placement order',
      options: { largest: 'Largest first', listed: 'As listed' },
      default: 'largest',
      advanced: true,
    }),
    reserved: f.list({
      label: 'Blocks already in use',
      of: f.text({ label: 'Block', maxLength: 32 }),
      max: 32,
      default: [],
      advanced: true,
      help: 'Ranges inside the address block to leave alone.',
    }),
  },
  outputs: {
    share: f.percent({ label: 'Share of the block allocated', decimals: 1 }),
    allocated: f.integer({ label: 'Addresses allocated' }),
    free: f.integer({ label: 'Addresses left free' }),
    tightest: f.text({
      label: 'Smallest block that fits',
      help: 'The smallest empty block that holds all of these subnets.',
    }),
    optimal: f.boolean({
      label: 'Proven optimal',
      help: 'True when no other arrangement could use fewer addresses or fit where this one fails.',
    }),
    plan: f.table({
      label: 'Subnets',
      columns: {
        name: f.text({ label: 'Name' }),
        subnet: f.text({ label: 'Subnet' }),
        first: f.text({ label: 'First usable' }),
        last: f.text({ label: 'Last usable' }),
        usable: f.integer({ label: 'Usable' }),
        mask: f.text({ label: 'Mask' }),
      },
    }),
    capacity: f.table({
      label: 'Capacity and gateways',
      columns: {
        name: f.text({ label: 'Name' }),
        needed: f.integer({ label: 'Needed' }),
        spare: f.integer({ label: 'Spare' }),
        gateway: f.optional(f.text({ label: 'Gateway' })),
      },
    }),
    open: f.list({
      label: 'Free blocks',
      max: MOST_FREE,
      of: f.text({ label: 'Block' }),
      help: 'Unallocated ranges. Beyond 500, the largest 500 are listed.',
    }),
    map: f.hidden(
      f.table({
        label: 'Address map',
        columns: {
          name: f.text({ label: 'Range' }),
          use: f.text({ label: 'Use' }),
          addresses: f.integer({ label: 'Addresses' }),
        },
      }),
    ),
  },
  chart: [
    {
      type: 'treemap',
      table: 'map',
      title: 'How the block is divided',
      label: 'name',
      value: 'addresses',
      group: 'use',
    },
    {
      type: 'bar',
      table: 'capacity',
      title: 'Needed and spare hosts per subnet',
      x: 'name',
      y: ['needed', 'spare'],
      stacked: true,
    },
  ],
  compute: ({ block, needs, growth, rule, order, reserved }) => {
    const space = readBlock(block, 'block');
    const held: Block[] = [];
    for (const r of reserved) {
      if (!r.trim()) continue;
      const b = readBlock(r, 'reserved');
      check(
        b.start >= space.start && b.start + b.size <= space.start + space.size,
        `${cidr(b)} is outside ${cidr(space)}.`,
        'reserved',
      );
      held.push(b);
    }
    const busy = merge(held);

    const items = needs.map((n, i) => {
      const link = rule === 'links' && n.hosts <= 2;
      const needed = link ? n.hosts : Math.ceil((n.hosts * (100 + growth)) / 100 - 1e-9);
      const size = sizeFor(needed, rule);
      const name = n.name.trim() || `Subnet ${i + 1}`;
      if (size === null) refuse(`${name} needs more addresses than IPv4 has.`, 'needs');
      return { i, name, needed, size };
    });
    const bySize = items.slice().sort((a, b) => b.size - a.size || a.i - b.i);
    const queue = order === 'largest' ? bySize : items;
    const total = sum(items.map((x) => x.size));
    check(total <= 2 ** 32, 'Together these subnets need more addresses than IPv4 has.', 'needs');
    const fit = prefixOf(2 ** Math.ceil(Math.log2(total)));

    const got = place(
      space,
      busy,
      queue.map((x) => x.size),
    );
    if ('failed' in got) {
      const x = queue[got.failed];
      const hint = !busy.length
        ? `Use a /${fit} or larger.`
        : order === 'listed' &&
            'starts' in
              place(
                space,
                busy,
                bySize.map((y) => y.size),
              )
          ? 'Place the largest first and they all fit.'
          : 'Use a larger block or free up some of the blocks in use.';
      refuse(
        `${x.name} needs ${count(x.size)} addresses (/${prefixOf(x.size)}) and no free range in ${cidr(space)} holds them. ${hint}`,
        'block',
      );
    }

    const rows = queue
      .map((x, k) => ({ ...x, start: got.starts[k] }))
      .sort((a, b) => a.start - b.start);
    const plan = rows.map((r) => {
      const [head, tail] = edgesIn(r.size, rule);
      const usable = usableIn(r.size, rule);
      return {
        name: r.name,
        subnet: cidr(r),
        mask: show(2 ** 32 - r.size),
        first: show(r.start + head),
        last: show(r.start + r.size - 1 - tail),
        gateway: r.size === 2 ? null : show(r.start + 1),
        needed: r.needed,
        usable,
        spare: usable - r.needed,
      };
    });

    const allocated = sum(rows.map((r) => r.size));
    const kept = sum(busy.map((b) => b.size));
    const free = space.size - allocated - kept;
    let open = gaps(space, merge([...busy, ...rows])).flatMap(cover);
    if (open.length > MOST_FREE)
      open = open
        .sort((a, b) => b.size - a.size || a.start - b.start)
        .slice(0, MOST_FREE)
        .sort((a, b) => a.start - b.start);

    const map = rows.map((r) => ({
      name: `${r.name} ${cidr(r)}`,
      use: 'Allocated',
      addresses: r.size,
    }));
    if (kept) map.push({ name: 'Already in use', use: 'Already in use', addresses: kept });
    if (free) map.push({ name: 'Free', use: 'Free', addresses: free });

    return {
      share: (allocated / space.size) * 100,
      allocated,
      free,
      tightest: `/${fit}`,
      optimal: order === 'largest' || !busy.length,
      plan: plan.map(({ name, subnet, first, last, usable, mask }) => ({
        name,
        subnet,
        first,
        last,
        usable,
        mask,
      })),
      capacity: plan.map(({ name, needed, spare, gateway }) => ({ name, needed, spare, gateway })),
      open: open.map(cidr),
      map,
    };
  },
  checks: {
    'Subnets are aligned, inside the block, and disjoint': (o, i) => {
      const space = readBlock(i.block, 'block');
      const blocks = o.plan.map((r) => readBlock(r.subnet, 'block'));
      const held = merge(i.reserved.filter((r) => r.trim()).map((r) => readBlock(r, 'reserved')));
      const all = [...blocks, ...held].sort((a, b) => a.start - b.start);
      return (
        blocks.length === i.needs.length &&
        all.every(
          (b, k) =>
            b.start >= space.start &&
            b.start + b.size <= space.start + space.size &&
            (!k || all[k - 1].start + all[k - 1].size <= b.start),
        )
      );
    },
    'Every subnet holds its hosts': (o) =>
      o.capacity.every(
        (r, k) => o.plan[k].usable >= r.needed && r.spare === o.plan[k].usable - r.needed,
      ),
    'The map covers the whole block': (o, i) =>
      sum(o.map.map((m) => m.addresses)) === readBlock(i.block, 'block').size,
  },
  probes: [
    { block: '10.0.0.0/8', needs: many, order: 'listed' },
    {
      block: '0.0.0.0/0',
      needs: many,
      reserved: Array.from({ length: 32 }, (_, i) => `${i * 7 + 1}.3.5.${i * 3 + 1}/32`),
    },
  ],
  examples: [
    {
      title: 'Office network in a /22',
      inputs: {
        block: '10.20.0.0/22',
        needs: [
          { name: 'Staff', hosts: 200 },
          { name: 'Guest Wi-Fi', hosts: 150 },
          { name: 'Servers', hosts: 40 },
          { name: 'Voice', hosts: 90 },
          { name: 'Cameras', hosts: 25 },
          { name: 'Management', hosts: 12 },
          { name: 'Uplink', hosts: 2 },
        ],
      },
      outputs: {
        share: 73.828125,
        allocated: 756,
        free: 268,
        tightest: '/22',
        optimal: true,
        plan: [
          { subnet: '10.20.0.0/24', mask: '255.255.255.0', first: '10.20.0.1' },
          { subnet: '10.20.1.0/24', last: '10.20.1.254' },
          { name: 'Voice', subnet: '10.20.2.0/25', mask: '255.255.255.128' },
          { name: 'Servers', subnet: '10.20.2.128/26' },
          { subnet: '10.20.2.192/27', usable: 30 },
          { subnet: '10.20.2.224/28', usable: 14 },
          { subnet: '10.20.2.240/30', last: '10.20.2.242' },
        ],
        capacity: [
          { spare: 54 },
          { spare: 104 },
          { spare: 36 },
          { gateway: '10.20.2.129' },
          { spare: 5 },
          { spare: 2 },
          { spare: 0 },
        ],
        open: ['10.20.2.244/30', '10.20.2.248/29', '10.20.3.0/24'],
      },
    },
    {
      title: 'Branch with /31 links',
      inputs: {
        block: '192.168.1.0/24',
        rule: 'links',
        needs: [
          { name: 'Sales', hosts: 50 },
          { name: 'Support', hosts: 25 },
          { name: 'Lab', hosts: 10 },
          { name: 'Link A', hosts: 2 },
          { name: 'Link B', hosts: 2 },
        ],
      },
      outputs: {
        allocated: 116,
        tightest: '/25',
        plan: [
          { subnet: '192.168.1.0/26' },
          { subnet: '192.168.1.64/27' },
          { subnet: '192.168.1.96/28' },
          { subnet: '192.168.1.112/31', first: '192.168.1.112', last: '192.168.1.113' },
          { subnet: '192.168.1.114/31', usable: 2 },
        ],
        capacity: [{}, {}, {}, { gateway: null }, { gateway: null }],
        open: ['192.168.1.116/30', '192.168.1.120/29', '192.168.1.128/25'],
      },
    },
    {
      title: 'Cloud VPC with growth and a used range',
      inputs: {
        block: '10.0.0.0/16',
        rule: 'cloud',
        growth: 50,
        reserved: ['10.0.0.0/20'],
        needs: [
          { name: 'Public A', hosts: 200 },
          { name: 'Private A', hosts: 900 },
          { name: 'Data A', hosts: 50 },
        ],
      },
      outputs: {
        allocated: 2688,
        free: 58752,
        plan: [
          { subnet: '10.0.16.0/21', first: '10.0.16.4', usable: 2043 },
          { subnet: '10.0.24.0/23', last: '10.0.25.254' },
          { subnet: '10.0.26.0/25', usable: 123 },
        ],
        capacity: [{ spare: 693 }, { spare: 207 }, { spare: 48 }],
        open: [
          '10.0.26.128/25',
          '10.0.27.0/24',
          '10.0.28.0/22',
          '10.0.32.0/19',
          '10.0.64.0/18',
          '10.0.128.0/17',
        ],
      },
    },
    {
      title: 'Placed in listed order',
      inputs: {
        block: '172.16.8.0/21',
        order: 'listed',
        needs: [
          { name: 'Small', hosts: 20 },
          { name: 'Large', hosts: 500 },
          { name: 'Medium', hosts: 100 },
        ],
      },
      outputs: {
        allocated: 672,
        tightest: '/22',
        optimal: true,
        plan: [
          { subnet: '172.16.8.0/27' },
          { subnet: '172.16.8.128/25' },
          { subnet: '172.16.10.0/23' },
        ],
        open: ['172.16.8.32/27', '172.16.8.64/26', '172.16.9.0/24', '172.16.12.0/22'],
      },
    },
  ],
  refusals: [
    {
      inputs: { block: '192.168.0.0/24', needs: [{ name: 'Campus', hosts: 300 }] },
      message: '/23 or larger',
    },
    {
      inputs: {
        block: '10.0.0.0/24',
        needs: [{ name: 'A', hosts: 10 }],
        reserved: ['10.0.1.0/26'],
      },
      message: 'outside',
    },
  ],
});
