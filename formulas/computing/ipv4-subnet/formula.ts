import { check, defineFormula, f, refuse } from 'formulast';

const show = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');

export default defineFormula({
  title: 'IPv4 subnet',
  summary: 'Finds the network, broadcast address, and usable host range of an IPv4 CIDR block.',
  about:
    'Give any address in the block with its prefix length, such as 192.168.1.130/26. Ordinary subnets reserve the first address for the network and the last for broadcast. A /31 is treated as a point-to-point link with two usable addresses, and a /32 as a single host.',
  tags: ['cidr', 'subnet mask', 'networking', 'ip address', 'netmask', 'vlsm'],
  equation: 'addresses = 2^(32 − prefix)\nusable hosts = addresses − 2',
  sources: [
    {
      title: 'RFC 4632, Classless Inter-domain Routing',
      url: 'https://www.rfc-editor.org/rfc/rfc4632',
    },
  ],
  inputs: {
    cidr: f.text({ label: 'Address and prefix', maxLength: 32, help: 'For example 10.0.0.0/22.' }),
  },
  outputs: {
    network: f.text({ label: 'Network' }),
    mask: f.text({ label: 'Subnet mask' }),
    wildcard: f.text({ label: 'Wildcard mask' }),
    first: f.text({ label: 'First host' }),
    last: f.text({ label: 'Last host' }),
    broadcast: f.optional(f.text({ label: 'Broadcast' })),
    hosts: f.integer({ label: 'Usable hosts' }),
    scope: f.text({ label: 'Address type' }),
  },
  compute: ({ cidr }) => {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*\/\s*(\d{1,2})$/.exec(cidr.trim());
    if (!m) refuse('Write an address and prefix, such as 192.168.1.0/24.', 'cidr');
    const o = m.slice(1, 5).map(Number);
    const p = Number(m[5]);
    check(
      o.every((x) => x <= 255),
      'Each part of an address is between 0 and 255.',
      'cidr',
    );
    check(p <= 32, 'The prefix is between 0 and 32.', 'cidr');
    const ip = ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0;
    const size = 2 ** (32 - p);
    const net = Math.floor(ip / size) * size;
    const end = net + size - 1;
    const edge = p >= 31 ? 0 : 1;
    const [a, b] = o;
    const scope =
      a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
        ? 'Private'
        : a === 127
          ? 'Loopback'
          : a === 169 && b === 254
            ? 'Link-local'
            : a === 100 && b >= 64 && b <= 127
              ? 'Shared (carrier-grade NAT)'
              : a >= 224 && a <= 239
                ? 'Multicast'
                : a === 0 || a >= 240
                  ? 'Reserved'
                  : 'Public';
    return {
      network: `${show(net)}/${p}`,
      mask: show(2 ** 32 - size),
      wildcard: show(size - 1),
      first: show(net + edge),
      last: show(end - edge),
      broadcast: edge ? show(end) : null,
      hosts: size - 2 * edge,
      scope,
    };
  },
  examples: [
    {
      title: 'Office /26',
      inputs: { cidr: '192.168.1.130/26' },
      outputs: {
        network: '192.168.1.128/26',
        mask: '255.255.255.192',
        first: '192.168.1.129',
        last: '192.168.1.190',
        broadcast: '192.168.1.191',
        hosts: 62,
        scope: 'Private',
      },
    },
    {
      title: 'Point-to-point',
      inputs: { cidr: '203.0.113.9/31' },
      outputs: { hosts: 2, first: '203.0.113.8', broadcast: null },
    },
    {
      title: 'Everything',
      inputs: { cidr: '8.8.8.8/0' },
      outputs: { network: '0.0.0.0/0', mask: '0.0.0.0', hosts: 4294967294 },
    },
  ],
  refusals: [{ inputs: { cidr: '300.1.1.1/8' }, message: '0 and 255' }],
});
