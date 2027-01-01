import { converter } from '../_shared/convert';

export default converter({
  title: 'Data rate converter',
  summary:
    'Converts transfer speeds between bits per second and bytes per second at every common scale.',
  about:
    'Internet plans are sold in megabits per second, while downloads usually report megabytes per second. Eight bits make one byte, so a 100 Mbit/s connection tops out at 12.5 MB/s before protocol overhead. Decimal prefixes step by 1,000 and binary prefixes by 1,024.',
  tags: [
    'bandwidth',
    'bitrate',
    'mbps to mb/s',
    'internet speed',
    'download speed',
    'throughput',
    'gbps',
    'data transfer',
    'how many mb/s is this in mbps',
  ],
  sources: [
    {
      title: 'NIST: Prefixes for binary multiples',
      url: 'https://physics.nist.gov/cuu/Units/binary.html',
    },
  ],
  label: 'Data rate',
  units: {
    bps: ['Bits per second', 'bit/s', 1],
    kbps: ['Kilobits per second', 'kbit/s', 1e3],
    mbps: ['Megabits per second', 'Mbit/s', 1e6],
    gbps: ['Gigabits per second', 'Gbit/s', 1e9],
    tbps: ['Terabits per second', 'Tbit/s', 1e12],
    bytes: ['Bytes per second', 'B/s', 8],
    kbytes: ['Kilobytes per second', 'kB/s', 8e3],
    mbytes: ['Megabytes per second', 'MB/s', 8e6],
    gbytes: ['Gigabytes per second', 'GB/s', 8e9],
    kibs: ['Kibibytes per second', 'KiB/s', 8 * 1024],
    mibs: ['Mebibytes per second', 'MiB/s', 8 * 1024 ** 2],
    gibs: ['Gibibytes per second', 'GiB/s', 8 * 1024 ** 3],
  },
  examples: [
    {
      title: 'Broadband in megabytes per second',
      inputs: { value: 300, from: 'mbps', to: 'mbytes' },
      outputs: { result: 37.5 },
      tolerance: 7.5e-5,
    },
    {
      title: 'A gigabit link in mebibytes per second',
      inputs: { value: 1, from: 'gbps', to: 'mibs' },
      outputs: { result: 119.20929 },
      tolerance: 0.00024,
    },
    {
      title: 'Kilobytes to kilobits per second',
      inputs: { value: 64, from: 'kbytes', to: 'kbps' },
      outputs: { result: 512.0 },
      tolerance: 0.001,
    },
  ],
});
