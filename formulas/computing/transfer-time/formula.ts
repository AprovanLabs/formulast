import { defineFormula, f } from 'formulast';
import {
  followsRate,
  followsSize,
  RATE_UNITS,
  rateUnit,
  SIZE_UNITS,
  showDuration,
  showRate,
  sizeUnit,
} from '../_shared/units';

const COMMON: [string, number][] = [
  ['10 Mbit/s', 1e7],
  ['50 Mbit/s', 5e7],
  ['100 Mbit/s', 1e8],
  ['300 Mbit/s', 3e8],
  ['1 Gbit/s', 1e9],
  ['10 Gbit/s', 1e10],
];

export default defineFormula({
  title: 'File transfer time',
  summary: 'Estimates how long a file or backup takes to move over a connection of a given speed.',
  about:
    'File sizes are usually quoted in bytes and connection speeds in bits per second, and one byte is eight bits. Real transfers rarely reach the advertised speed because of protocol overhead, congestion, and slow disks, so set an efficiency below 100% for a more cautious estimate. The result assumes the speed holds steady for the whole transfer.',
  tags: [
    'download time',
    'upload time',
    'file transfer',
    'bandwidth',
    'throughput',
    'networking',
    'backup',
    'mbps',
    'how long to download a file',
  ],
  equation: 'time = size in bits ÷ (speed in bits per second × efficiency)',
  inputs: {
    size: f.number({
      label: 'Data size',
      unit: 'GB',
      follows: followsSize('sizeUnit'),
      min: 0.001,
      max: 1e9,
    }),
    sizeUnit: sizeUnit('Size unit', 'GB'),
    speed: f.number({
      label: 'Connection speed',
      unit: 'Mbit/s',
      follows: followsRate('speedUnit'),
      min: 0.001,
      max: 1e9,
    }),
    speedUnit: rateUnit('Speed unit', 'Mbps'),
    efficiency: f.percent({
      label: 'Share of speed achieved',
      min: 1,
      max: 100,
      default: 100,
      help: 'TCP over Ethernet tops out near 94%.',
    }),
  },
  outputs: {
    duration: f.text({ label: 'Transfer time' }),
    seconds: f.number({ label: 'In seconds', unit: 's' }),
    hours: f.number({ label: 'In hours', unit: 'h' }),
    effective: f.text({ label: 'Effective speed' }),
    megabytesPerSecond: f.number({ label: 'Effective throughput', unit: 'MB/s' }),
    comparison: f.table({
      label: 'At other speeds',
      columns: { link: f.text({ label: 'Speed' }), time: f.text({ label: 'Time' }) },
    }),
  },
  compute: ({ size, sizeUnit, speed, speedUnit, efficiency }) => {
    const bits = size * SIZE_UNITS[sizeUnit] * 8;
    const k = efficiency / 100;
    const rate = speed * RATE_UNITS[speedUnit] * k;
    const seconds = bits / rate;
    return {
      duration: showDuration(seconds),
      seconds,
      hours: seconds / 3600,
      effective: showRate(rate),
      megabytesPerSecond: rate / 8e6,
      comparison: COMMON.map(([link, r]) => ({ link, time: showDuration(bits / (r * k)) })),
    };
  },
  examples: [
    {
      title: '50 GB game at 200 Mbit/s',
      inputs: { size: 50, speed: 200 },
      outputs: {
        duration: '33 min 20 s',
        seconds: 2000,
        megabytesPerSecond: 25,
        effective: '200.00 Mbit/s',
      },
    },
    {
      title: '2 TB backup at 80% of 1 Gbit/s',
      inputs: { size: 2, sizeUnit: 'TB', speed: 1, speedUnit: 'Gbps', efficiency: 80 },
      outputs: { duration: '5 h 33 min', seconds: 20000, megabytesPerSecond: 100 },
    },
    {
      title: 'Copy to a disk at 120 MB/s',
      inputs: { size: 64, sizeUnit: 'GiB', speed: 120, speedUnit: 'MBps' },
      outputs: { seconds: 572.6623061, duration: '9 min 33 s' },
    },
    {
      title: 'Small file',
      inputs: { size: 500, sizeUnit: 'kB', speed: 100 },
      outputs: { duration: '40 ms', seconds: 0.04 },
    },
  ],
});
