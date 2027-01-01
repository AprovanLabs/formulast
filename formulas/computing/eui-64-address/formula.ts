import { check, defineFormula, f, refuse } from 'formulast';
import { groupsOf, parseV6, showV6 } from '../_shared/ip';

const two = (n: number) => n.toString(16).padStart(2, '0');
const macText = (b: number[]) => b.map(two).join(':');

function readMac(text: string): number[] {
  const t = text.trim();
  const ok =
    /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(t) ||
    /^([0-9a-f]{2}[:-]){7}[0-9a-f]{2}$/i.test(t) ||
    /^[0-9a-f]{4}(\.[0-9a-f]{4}){2,3}$/i.test(t) ||
    /^([0-9a-f]{12}|[0-9a-f]{16})$/i.test(t);
  check(ok, 'Enter a MAC address such as 00:1a:2b:3c:4d:5e.', 'mac');
  const hex = t.replace(/[:.-]/g, '');
  return Array.from({ length: hex.length / 2 }, (_, i) =>
    parseInt(hex.slice(2 * i, 2 * i + 2), 16),
  );
}

const toBig = (b: number[]) => b.reduce((v, x) => (v << 8n) | BigInt(x), 0n);
const idText = (v: bigint) =>
  groupsOf(v)
    .slice(4)
    .map((g) => g.toString(16).padStart(4, '0'))
    .join(':');

export default defineFormula({
  title: 'EUI-64 address',
  summary: 'Builds an IPv6 address from a MAC address and prefix, or recovers the MAC from one.',
  about:
    'Stateless autoconfiguration can form the lower 64 bits of an IPv6 address from the hardware address. The six MAC bytes are split in half, ff:fe is inserted between them, and the universal/local bit in the first byte is flipped. A native 64-bit EUI-64 only has that bit flipped. Many modern systems use random or opaque interface identifiers for privacy, so an address often carries no MAC at all.',
  tags: [
    'eui-64',
    'eui64',
    'mac to ipv6',
    'ipv6 to mac',
    'slaac',
    'link-local',
    'interface identifier',
    'ipv6',
    'networking',
  ],
  equation:
    'aa:bb:cc:dd:ee:ff → (aa ⊕ 02):bb:cc:ff:fe:dd:ee:ff\naddress = 64-bit prefix ‖ interface identifier',
  sources: [
    {
      title: 'RFC 4291, IP Version 6 Addressing Architecture, appendix A',
      url: 'https://www.rfc-editor.org/rfc/rfc4291#appendix-A',
    },
    {
      title: 'RFC 2464, Transmission of IPv6 Packets over Ethernet Networks',
      url: 'https://www.rfc-editor.org/rfc/rfc2464',
    },
  ],
  inputs: {
    direction: f.choice({
      label: 'Convert',
      default: 'forward',
      options: { forward: 'MAC to IPv6', reverse: 'IPv6 to MAC' },
    }),
    mac: f.optional(
      f.text({ label: 'MAC address', maxLength: 40, when: { direction: 'forward' } }),
    ),
    prefix: f.text({
      label: 'IPv6 prefix',
      maxLength: 60,
      default: 'fe80::/64',
      when: { direction: 'forward' },
      help: 'A /64 prefix. fe80::/64 gives the link-local address.',
    }),
    ipv6: f.optional(
      f.text({ label: 'IPv6 address', maxLength: 60, when: { direction: 'reverse' } }),
    ),
  },
  outputs: {
    address: f.text({ label: 'IPv6 address' }),
    hardware: f.text({ label: 'Hardware address' }),
    identifier: f.text({ label: 'Interface identifier' }),
    linkLocal: f.text({ label: 'Link-local address' }),
    solicited: f.text({ label: 'Solicited-node multicast address' }),
    scope: f.text({ label: 'Hardware address type' }),
  },
  headline: { direction: { reverse: 'hardware' } },
  compute: (i) => {
    let hw: number[];
    let id: bigint;
    let full: bigint;
    if (i.direction === 'forward') {
      check(i.mac !== null, 'Enter a MAC address.', 'mac');
      hw = readMac(i.mac);
      const eui = hw.length === 6 ? [...hw.slice(0, 3), 0xff, 0xfe, ...hw.slice(3)] : hw.slice();
      eui[0] ^= 2;
      id = toBig(eui);
      const [head, len, ...rest] = i.prefix.trim().split('/');
      const p = parseV6(head);
      if (p === null || rest.length)
        refuse('Enter an IPv6 prefix such as 2001:db8:1::/64.', 'prefix');
      check(len === undefined || len === '64', 'EUI-64 needs a /64 prefix.', 'prefix');
      check(
        (p & ((1n << 64n) - 1n)) === 0n,
        'The lower 64 bits of the prefix must be zero.',
        'prefix',
      );
      full = p | id;
    } else {
      check(i.ipv6 !== null, 'Enter an IPv6 address.', 'ipv6');
      const a = parseV6(
        i.ipv6
          .trim()
          .replace(/\/\d{1,3}$/, '')
          .replace(/%.*$/, ''),
      );
      if (a === null) refuse('Enter an IPv6 address such as fe80::21a:2bff:fe3c:4d5e.', 'ipv6');
      full = a;
      id = a & ((1n << 64n) - 1n);
      const b = Array.from({ length: 8 }, (_, k) => Number((id >> BigInt(56 - 8 * k)) & 255n));
      check(
        b[3] === 0xff && b[4] === 0xfe,
        'This address has no ff:fe in the middle of its interface identifier, so it was not built from a MAC address.',
        'ipv6',
      );
      hw = [b[0] ^ 2, b[1], b[2], b[5], b[6], b[7]];
    }
    return {
      address: showV6(full),
      hardware: macText(hw),
      identifier: idText(id),
      linkLocal: showV6((0xfe80n << 112n) | id),
      solicited: showV6((0xff02n << 112n) | (1n << 32n) | 0xff000000n | (id & 0xffffffn)),
      scope: `${hw[0] & 2 ? 'Locally administered' : 'Universally administered'} ${hw[0] & 1 ? 'multicast' : 'unicast'}`,
    };
  },
  examples: [
    {
      title: 'RFC 2464 example on a global prefix',
      inputs: { mac: '34-56-78-9A-BC-DE', prefix: '2001:db8:abcd:12::/64' },
      outputs: {
        identifier: '3656:78ff:fe9a:bcde',
        address: '2001:db8:abcd:12:3656:78ff:fe9a:bcde',
        solicited: 'ff02::1:ff9a:bcde',
      },
    },
    {
      title: 'Link-local by default',
      inputs: { mac: '00fc.ba12.3456' },
      outputs: { address: 'fe80::2fc:baff:fe12:3456', hardware: '00:fc:ba:12:34:56' },
    },
    {
      title: 'Locally administered address',
      inputs: { mac: '02:00:5e:10:00:01' },
      outputs: { address: 'fe80::5eff:fe10:1', scope: 'Locally administered unicast' },
    },
    {
      title: 'Native 64-bit identifier',
      inputs: { mac: '00:12:4b:00:01:02:03:04' },
      outputs: { identifier: '0212:4b00:0102:0304' },
    },
    {
      title: 'Recovering the MAC address',
      inputs: { direction: 'reverse', ipv6: '2001:db8::3656:78ff:fe9a:bcde' },
      outputs: { hardware: '34:56:78:9a:bc:de', linkLocal: 'fe80::3656:78ff:fe9a:bcde' },
    },
  ],
  refusals: [
    { inputs: { direction: 'reverse', ipv6: '2001:db8::1' }, message: 'no ff:fe' },
    { inputs: { mac: '00:11:22:33:44:55', prefix: '2001:db8::/48' }, message: '/64' },
  ],
});
