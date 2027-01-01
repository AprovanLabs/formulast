import { check, defineFormula, f } from 'formulast';

const TUNNELS = {
  none: 'None',
  wireguard4: 'WireGuard over IPv4',
  wireguard6: 'WireGuard over IPv6',
  vxlan4: 'VXLAN over IPv4',
  vxlan6: 'VXLAN over IPv6',
  gre: 'GRE over IPv4',
  ipip: 'IP-in-IP over IPv4',
  custom: 'Custom',
} as const;

export default defineFormula({
  title: 'TCP throughput overhead',
  summary: 'Works out the usable TCP throughput left after Ethernet, IP, TCP, and tunnel headers.',
  about:
    'Every packet spends part of the link on headers. This assumes a bulk transfer of full-size segments in one direction. On Ethernet each frame adds 14 bytes of header, 4 of checksum, 8 of preamble, and a 12-byte gap. The MTU is the largest IP packet on the outer link; a tunnel’s headers come out of it and shrink the inner MTU. Tunnel presets use the standard header sizes. Acknowledgments on the return path, retransmissions, and window limits are not counted.',
  tags: [
    'goodput',
    'tcp overhead',
    'mss',
    'mtu',
    'protocol efficiency',
    'jumbo frames',
    'wireguard mtu',
    'networking',
    'throughput',
    'max tcp throughput on gigabit',
  ],
  equation:
    'MSS = MTU − tunnel − IP − TCP\nwire = MTU + link framing\nefficiency = MSS ÷ wire\ngoodput = link rate × efficiency',
  sources: [
    {
      title: 'RFC 9293, Transmission Control Protocol',
      url: 'https://www.rfc-editor.org/rfc/rfc9293',
    },
    {
      title: 'RFC 7348, Virtual eXtensible Local Area Network (VXLAN)',
      url: 'https://www.rfc-editor.org/rfc/rfc7348',
    },
    { title: 'WireGuard protocol and cryptography', url: 'https://www.wireguard.com/protocol/' },
  ],
  inputs: {
    link: f.number({ label: 'Link speed', unit: 'Mbit/s', min: 0.001, max: 1e8 }),
    mtu: f.integer({ label: 'Link MTU', unit: 'bytes', min: 576, max: 65535, default: 1500 }),
    ip: f.choice({
      label: 'IP version inside',
      default: 'v4',
      options: { v4: 'IPv4 (20 bytes)', v6: 'IPv6 (40 bytes)' },
    }),
    timestamps: f.boolean({
      label: 'TCP timestamps (12 bytes)',
      default: true,
      help: 'On by default in Linux and most other systems.',
    }),
    tunnel: f.choice<keyof typeof TUNNELS>({ label: 'Tunnel', default: 'none', options: TUNNELS }),
    tunnelBytes: f.integer({
      label: 'Tunnel overhead',
      unit: 'bytes',
      min: 0,
      max: 2000,
      default: 0,
      when: { tunnel: ['wireguard4', 'wireguard6', 'vxlan4', 'vxlan6', 'gre', 'ipip', 'custom'] },
      follows: {
        tunnel: {
          wireguard4: { default: 60 },
          wireguard6: { default: 80 },
          vxlan4: { default: 50 },
          vxlan6: { default: 70 },
          gre: { default: 24 },
          ipip: { default: 20 },
          custom: { default: 60 },
        },
      },
    }),
    framing: f.choice({
      label: 'Link layer',
      default: 'ethernet',
      options: {
        ethernet: 'Ethernet (38 bytes)',
        vlan: 'Ethernet with VLAN tag (42 bytes)',
        qinq: 'Ethernet with two VLAN tags (46 bytes)',
        none: 'None, rate measured at IP layer',
      },
    }),
  },
  outputs: {
    goodput: f.number({ label: 'Usable throughput', unit: 'Mbit/s' }),
    megabytes: f.number({ label: 'Usable throughput in bytes', unit: 'MB/s' }),
    efficiency: f.percent({ label: 'Efficiency', decimals: 2 }),
    overhead: f.percent({ label: 'Overhead', decimals: 2 }),
    innerMtu: f.optional(f.integer({ label: 'MTU inside the tunnel', unit: 'bytes' })),
    mss: f.integer({ label: 'Maximum segment size', unit: 'bytes' }),
    wire: f.integer({ label: 'Bytes on the wire per packet', unit: 'bytes' }),
    pps: f.number({ label: 'Packets per second', unit: 'packets/s', decimals: 0 }),
  },
  compute: (i) => {
    const ip = i.ip === 'v4' ? 20 : 40;
    const tcp = 20 + (i.timestamps ? 12 : 0);
    const frame = { ethernet: 38, vlan: 42, qinq: 46, none: 0 }[i.framing];
    const inner = i.mtu - i.tunnelBytes;
    const mss = inner - ip - tcp;
    check(
      mss > 0,
      'The headers leave no room for data. Raise the MTU or lower the tunnel overhead.',
      'mtu',
    );
    const wire = i.mtu + frame;
    const e = mss / wire;
    const goodput = i.link * e;
    return {
      goodput,
      megabytes: goodput / 8,
      efficiency: e * 100,
      overhead: (1 - e) * 100,
      innerMtu: i.tunnelBytes > 0 ? inner : null,
      mss,
      wire,
      pps: (i.link * 1e6) / (wire * 8),
    };
  },
  examples: [
    {
      title: 'Gigabit Ethernet with timestamps',
      inputs: { link: 1000 },
      outputs: { mss: 1448, wire: 1538, goodput: 941.482445, megabytes: 117.685306 },
    },
    {
      title: 'Classic 1460-byte segments',
      inputs: { link: 1000, timestamps: false },
      outputs: { mss: 1460, goodput: 949.284785, efficiency: 94.9284785, pps: 81274.3823 },
    },
    {
      title: 'IPv6 over jumbo frames',
      inputs: { link: 10000, mtu: 9000, ip: 'v6', timestamps: false },
      outputs: { mss: 8940, wire: 9038, goodput: 9891.56893 },
    },
    {
      title: 'WireGuard over IPv6',
      inputs: { link: 500, tunnel: 'wireguard6' },
      outputs: { innerMtu: 1420, mss: 1368, goodput: 444.73342 },
    },
    {
      title: 'VXLAN on a tagged link',
      inputs: { link: 10000, tunnel: 'vxlan4', framing: 'vlan', timestamps: false },
      outputs: { innerMtu: 1450, mss: 1410, wire: 1542 },
    },
  ],
  refusals: [
    {
      inputs: { link: 100, mtu: 576, tunnel: 'custom', tunnelBytes: 600 },
      message: 'no room for data',
    },
  ],
});
