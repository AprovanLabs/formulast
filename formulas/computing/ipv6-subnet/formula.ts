import { check, defineFormula, f, refuse } from 'formulast';
import { allOnes, groupsOf, maskOf, parseV6, showBlock, showV6 } from '../_shared/ip';

const TYPES: [string, number, string][] = [
  ['::', 128, 'Unspecified'],
  ['::1', 128, 'Loopback'],
  ['::ffff:0:0', 96, 'IPv4-mapped'],
  ['64:ff9b::', 96, 'IPv4/IPv6 translation'],
  ['64:ff9b:1::', 48, 'Local IPv4/IPv6 translation'],
  ['100::', 64, 'Discard-only'],
  ['2001::', 32, 'Teredo'],
  ['2001:db8::', 32, 'Documentation'],
  ['2002::', 16, '6to4'],
  ['3fff::', 20, 'Documentation'],
  ['2000::', 3, 'Global unicast'],
  ['fc00::', 7, 'Unique local'],
  ['fe80::', 10, 'Link-local'],
  ['ff00::', 8, 'Multicast'],
];

const SHOWN = 16;

/** Exact below 10^15, otherwise as a power of two. */
const count = (power: number) => (power <= 49 ? (1n << BigInt(power)).toString() : `2^${power}`);

export default defineFormula({
  title: 'IPv6 subnet',
  summary: 'Finds the range and size of an IPv6 prefix and lists the smaller subnets inside it.',
  about:
    'Enter any IPv6 address with its prefix length, such as 2001:db8:abcd::1/48. Providers commonly hand a site a /48 or /56, and each LAN segment takes a /64 so that devices can configure their own addresses. IPv6 has no broadcast address, so every address in the prefix is counted. Addresses are written in the short canonical form of RFC 5952. Very large counts are shown as powers of two, and the list stops after the first 16 subnets.',
  tags: [
    'ipv6',
    'cidr',
    'subnet',
    'networking',
    'ip address',
    'prefix',
    'slaac',
    'how many addresses in a prefix',
  ],
  equation: 'addresses = 2^(128 − prefix)\nsubnets = 2^(subnet prefix − prefix)',
  sources: [
    {
      title: 'RFC 4291, IP Version 6 Addressing Architecture',
      url: 'https://www.rfc-editor.org/rfc/rfc4291',
    },
    {
      title: 'RFC 5952, A Recommendation for IPv6 Address Text Representation',
      url: 'https://www.rfc-editor.org/rfc/rfc5952',
    },
    {
      title: 'IANA IPv6 Special-Purpose Address Registry',
      url: 'https://www.iana.org/assignments/iana-ipv6-special-registry/iana-ipv6-special-registry.xhtml',
    },
  ],
  inputs: {
    cidr: f.text({
      label: 'IPv6 address and prefix',
      maxLength: 64,
      help: 'For example 2001:db8:abcd::/48.',
    }),
    split: f.optional(
      f.integer({
        label: 'Split into subnets of prefix',
        min: 0,
        max: 128,
        help: 'Leave blank to skip splitting.',
      }),
    ),
  },
  outputs: {
    network: f.text({ label: 'Network' }),
    first: f.text({ label: 'First address' }),
    last: f.text({ label: 'Last address' }),
    expanded: f.text({ label: 'Expanded network address' }),
    addresses: f.text({ label: 'Addresses' }),
    scope: f.text({ label: 'Address type' }),
    subnetCount: f.optional(f.text({ label: 'Subnets' })),
    subnets: f.list({ label: 'First subnets', of: f.text({ label: 'Subnet' }) }),
  },
  compute: ({ cidr, split }) => {
    const m = /^([0-9a-fA-F:.]+)\s*\/\s*(\d{1,3})$/.exec(cidr.trim());
    const ip = m ? parseV6(m[1]) : null;
    if (!m || ip === null)
      refuse('Write an IPv6 address and prefix, such as 2001:db8::/48.', 'cidr');
    const p = Number(m[2]);
    check(p <= 128, 'The prefix is between 0 and 128.', 'cidr');
    const net = ip & maskOf(128, p);
    const last = net | allOnes(128 - p);
    const type = TYPES.find(
      ([base, len]) => (net & maskOf(128, len)) === parseV6(base) && p >= len,
    );
    let subnets: string[] = [];
    if (split !== null) {
      check(split >= p, `Choose a subnet prefix of at least ${p}.`, 'split');
      const n = Math.min(SHOWN, 2 ** Math.min(split - p, 8));
      const size = 1n << BigInt(128 - split);
      subnets = Array.from({ length: n }, (_, i) => showBlock(128, net + BigInt(i) * size, split));
    }
    return {
      network: showBlock(128, net, p),
      first: showV6(net),
      last: showV6(last),
      expanded: groupsOf(net)
        .map((g) => g.toString(16).padStart(4, '0'))
        .join(':'),
      addresses: count(128 - p),
      scope: type ? type[2] : 'Reserved or mixed',
      subnetCount: split === null ? null : count(split - p),
      subnets,
    };
  },
  examples: [
    {
      title: 'Site /56 split into /60s',
      inputs: { cidr: '2001:db8:abcd:12ff::1/56', split: 60 },
      outputs: {
        network: '2001:db8:abcd:1200::/56',
        last: '2001:db8:abcd:12ff:ffff:ffff:ffff:ffff',
        expanded: '2001:0db8:abcd:1200:0000:0000:0000:0000',
        addresses: '2^72',
        scope: 'Documentation',
        subnetCount: '16',
        subnets: [
          '2001:db8:abcd:1200::/60',
          '2001:db8:abcd:1210::/60',
          '2001:db8:abcd:1220::/60',
          '2001:db8:abcd:1230::/60',
          '2001:db8:abcd:1240::/60',
          '2001:db8:abcd:1250::/60',
          '2001:db8:abcd:1260::/60',
          '2001:db8:abcd:1270::/60',
          '2001:db8:abcd:1280::/60',
          '2001:db8:abcd:1290::/60',
          '2001:db8:abcd:12a0::/60',
          '2001:db8:abcd:12b0::/60',
          '2001:db8:abcd:12c0::/60',
          '2001:db8:abcd:12d0::/60',
          '2001:db8:abcd:12e0::/60',
          '2001:db8:abcd:12f0::/60',
        ],
      },
    },
    {
      title: 'Unique local /48 into /64s',
      inputs: { cidr: 'fd12:3456:789a::/48', split: 64 },
      outputs: {
        scope: 'Unique local',
        subnetCount: '65536',
        subnets: [
          'fd12:3456:789a::/64',
          'fd12:3456:789a:1::/64',
          'fd12:3456:789a:2::/64',
          'fd12:3456:789a:3::/64',
          'fd12:3456:789a:4::/64',
          'fd12:3456:789a:5::/64',
          'fd12:3456:789a:6::/64',
          'fd12:3456:789a:7::/64',
          'fd12:3456:789a:8::/64',
          'fd12:3456:789a:9::/64',
          'fd12:3456:789a:a::/64',
          'fd12:3456:789a:b::/64',
          'fd12:3456:789a:c::/64',
          'fd12:3456:789a:d::/64',
          'fd12:3456:789a:e::/64',
          'fd12:3456:789a:f::/64',
        ],
      },
    },
    {
      title: 'Point-to-point /127',
      inputs: { cidr: '2606:4700:0:0:1:0:0:3/127' },
      outputs: {
        network: '2606:4700::1:0:0:2/127',
        last: '2606:4700::1:0:0:3',
        addresses: '2',
        scope: 'Global unicast',
        subnetCount: null,
      },
    },
    {
      title: 'Whole address space',
      inputs: { cidr: '::/0', split: 2 },
      outputs: {
        network: '::/0',
        last: 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
        addresses: '2^128',
        subnets: ['::/2', '4000::/2', '8000::/2', 'c000::/2'],
      },
    },
  ],
  refusals: [
    { inputs: { cidr: '2001:db8::1::2/64' }, message: 'IPv6 address' },
    { inputs: { cidr: '2001:db8::/64', split: 48 }, message: 'at least 64' },
  ],
});
