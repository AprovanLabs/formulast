import { defineFormula, f } from 'formulast';
import { ceilSafe, followsRate, RATE_UNITS, rateUnit, showBytes, showRate } from '../_shared/units';

export default defineFormula({
  title: 'Bandwidth-delay product',
  summary:
    'Works out how much data must be in flight to fill a link, and the TCP window that needs.',
  about:
    'A sender can have at most one window of unacknowledged data outstanding per round trip. To use the full speed of a link, that window has to be at least the bandwidth multiplied by the round-trip time. This matters most on fast long-distance links. The original TCP header caps the window at 65,535 bytes; the window scale option raises the cap by a power of two up to 2^14. Give a window size to see the speed limit it imposes.',
  tags: [
    'bdp',
    'tcp window',
    'window scaling',
    'rtt',
    'latency',
    'throughput',
    'bandwidth',
    'networking',
    'long fat network',
    'what tcp window size do i need',
  ],
  equation: 'BDP (bits) = bandwidth (bit/s) × RTT (s)\nmax throughput = window × 8 ÷ RTT',
  sources: [
    {
      title: 'RFC 7323, TCP Extensions for High Performance',
      url: 'https://www.rfc-editor.org/rfc/rfc7323',
    },
  ],
  inputs: {
    bandwidth: f.number({
      label: 'Bandwidth',
      unit: 'Mbit/s',
      follows: followsRate('bandwidthUnit'),
      min: 0.001,
      max: 1e9,
    }),
    bandwidthUnit: rateUnit('Bandwidth unit', 'Mbps'),
    rtt: f.number({ label: 'Round-trip time', unit: 'ms', min: 0.001, max: 1e6 }),
    window: f.number({
      label: 'Current window size',
      unit: 'KiB',
      min: 0.1,
      max: 1e9,
      default: 64,
      help: 'The window to test against this link.',
    }),
  },
  outputs: {
    product: f.text({ label: 'Bandwidth-delay product' }),
    bytes: f.number({ label: 'Bytes in flight', unit: 'bytes', decimals: 0 }),
    bits: f.number({ label: 'Bits in flight', unit: 'bits', decimals: 0 }),
    scale: f.optional(
      f.integer({
        label: 'TCP window scale shift',
        help: 'Blank when even the largest scaled window, about 1 GiB, is too small.',
      }),
    ),
    limit: f.text({ label: 'Limit with current window' }),
    limitMbps: f.number({ label: 'Limit in Mbit/s', unit: 'Mbit/s' }),
    usage: f.percent({ label: 'Share of link usable', decimals: 1 }),
  },
  compute: ({ bandwidth, bandwidthUnit, rtt, window }) => {
    const rate = bandwidth * RATE_UNITS[bandwidthUnit];
    const t = rtt / 1000;
    const bits = rate * t;
    const bytes = bits / 8;
    let scale: number | null = null;
    for (let s = 0; s <= 14; s++)
      if (65535 * 2 ** s >= ceilSafe(bytes)) {
        scale = s;
        break;
      }
    const cap = (window * 1024 * 8) / t;
    return {
      product: showBytes(bytes, true),
      bytes,
      bits,
      scale,
      limit: showRate(Math.min(cap, rate)),
      limitMbps: Math.min(cap, rate) / 1e6,
      usage: Math.min(100, (cap / rate) * 100),
    };
  },
  examples: [
    {
      title: '1 Gbit/s across a continent',
      inputs: { bandwidth: 1, bandwidthUnit: 'Gbps', rtt: 80 },
      outputs: {
        bytes: 10000000,
        bits: 80000000,
        product: '9.54 MiB',
        scale: 8,
        limitMbps: 6.5536,
        usage: 0.65536,
      },
    },
    {
      title: 'Local network',
      inputs: { bandwidth: 100, rtt: 2 },
      outputs: { bytes: 25000, scale: 0, limitMbps: 100, usage: 100 },
    },
    {
      title: 'Satellite link',
      inputs: { bandwidth: 50, rtt: 600, window: 1024 },
      outputs: { bytes: 3750000, scale: 6, limitMbps: 13.98101333 },
    },
    {
      title: 'Beyond TCP scaling',
      inputs: { bandwidth: 400, bandwidthUnit: 'Gbps', rtt: 100 },
      outputs: { bytes: 5e9, scale: null },
    },
  ],
});
