import { converter } from '../_shared/convert';

export default converter({
  title: 'What is this data size in other units?',
  summary:
    'Converts data sizes between bits, bytes, decimal units such as GB, and binary units such as GiB.',
  about:
    'Decimal prefixes (kB, MB, GB, TB) step by 1,000 and are what drive makers and network providers use. Binary prefixes (KiB, MiB, GiB, TiB) step by 1,024. The gap between them is why a 1 TB drive shows up as about 931 GiB. One byte is eight bits.',
  tags: [
    'data',
    'storage',
    'file size',
    'bytes',
    'gb to mb',
    'mb to kb',
    'gib',
    'mib',
    'terabytes',
    'bits',
  ],
  sources: [
    {
      title: 'NIST: Prefixes for binary multiples',
      url: 'https://physics.nist.gov/cuu/Units/binary.html',
    },
  ],
  label: 'Data size',
  units: {
    bit: ['Bits', 'bit', 1 / 8],
    byte: ['Bytes', 'B', 1],
    kb: ['Kilobytes', 'kB', 1e3],
    mb: ['Megabytes', 'MB', 1e6],
    gb: ['Gigabytes', 'GB', 1e9],
    tb: ['Terabytes', 'TB', 1e12],
    pb: ['Petabytes', 'PB', 1e15],
    kib: ['Kibibytes', 'KiB', 1024],
    mib: ['Mebibytes', 'MiB', 1024 ** 2],
    gib: ['Gibibytes', 'GiB', 1024 ** 3],
    tib: ['Tebibytes', 'TiB', 1024 ** 4],
    pib: ['Pebibytes', 'PiB', 1024 ** 5],
    kbit: ['Kilobits', 'kbit', 1e3 / 8],
    mbit: ['Megabits', 'Mbit', 1e6 / 8],
    gbit: ['Gigabits', 'Gbit', 1e9 / 8],
  },
  examples: [
    {
      title: 'A 1 TB drive in gibibytes',
      inputs: { value: 1, from: 'tb', to: 'gib' },
      outputs: { result: 931.322575 },
      tolerance: 0.0019,
    },
    {
      title: 'A mebibyte in bytes',
      inputs: { value: 1, from: 'mib', to: 'byte' },
      outputs: { result: 1048576.0 },
      tolerance: 2.1,
    },
    {
      title: 'A gigabyte in megabytes',
      inputs: { value: 2.5, from: 'gb', to: 'mb' },
      outputs: { result: 2500.0 },
      tolerance: 0.005,
    },
    {
      title: 'Megabits in megabytes',
      inputs: { value: 100, from: 'mbit', to: 'mb' },
      outputs: { result: 12.5 },
      tolerance: 2.5e-5,
    },
    {
      title: 'A pebibyte in bytes',
      inputs: { value: 1, from: 'pib', to: 'byte' },
      outputs: { result: 1125899910000000.0 },
      tolerance: 2300000000.0,
    },
  ],
});
