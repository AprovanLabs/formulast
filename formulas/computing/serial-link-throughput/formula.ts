import { check, defineFormula, f } from 'formulast';
import { spanText, up } from '../_shared/systems';

export default defineFormula({
  title: 'Serial link throughput',
  summary:
    'Works out the usable data rate and transfer time of a UART or other framed serial link.',
  about:
    'A UART wraps every character in a start bit, an optional parity bit, and one or more stop bits, so the common 8N1 setting spends 10 bit times on 8 data bits. At 115,200 baud that is 11,520 bytes per second. For synchronous links such as SPI or CAN, choose a framed link and give the share of bits left after line coding. Packet headers, gaps between packets, and protocol acknowledgments can be added on top. One symbol is taken as one bit.',
  tags: [
    'uart',
    'baud rate',
    'serial port',
    'rs-232',
    'rs-485',
    '8n1',
    'bytes per second',
    'embedded',
    'spi transfer time',
    'how many bytes per second uart',
  ],
  equation:
    'bits per character = 1 + data + parity + stop\nbytes per second = baud ÷ bits per character\ntime = (payload + packets × overhead) × bits per byte ÷ bit rate + packets × gap',
  inputs: {
    kind: f.choice({
      label: 'Link type',
      default: 'uart',
      options: { uart: 'UART (asynchronous)', framed: 'Clocked or line-coded link' },
    }),
    rate: f.number({
      label: 'Baud rate',
      unit: 'baud',
      min: 1,
      max: 1e12,
      follows: { kind: { framed: { label: 'Bit rate', unit: 'bit/s' } } },
    }),
    size: f.number({ label: 'Data to send', unit: 'bytes', min: 0, max: 1e13 }),
    dataBits: f.integer({ label: 'Data bits', min: 5, max: 9, default: 8, when: { kind: 'uart' } }),
    parity: f.boolean({ label: 'Parity bit', default: false, when: { kind: 'uart' } }),
    stopBits: f.choice({
      label: 'Stop bits',
      default: 'one',
      options: { one: '1', oneHalf: '1.5', two: '2' },
      when: { kind: 'uart' },
    }),
    coding: f.choice({
      label: 'Line coding',
      default: 'none',
      when: { kind: 'framed' },
      options: {
        none: 'None',
        b8b10: '8b/10b',
        b4b5: '4b/5b',
        b64b66: '64b/66b',
        b128b130: '128b/130b',
        manchester: 'Manchester',
      },
    }),
    packet: f.optional(
      f.integer({
        label: 'Payload per packet',
        unit: 'bytes',
        min: 1,
        max: 1e9,
        help: 'Leave blank for one continuous stream.',
      }),
    ),
    header: f.integer({
      label: 'Overhead per packet',
      unit: 'bytes',
      min: 0,
      max: 1e6,
      default: 0,
      advanced: true,
      help: 'Headers, checksums, and acknowledgments. Needs a packet size.',
    }),
    gap: f.number({
      label: 'Idle gap per packet',
      unit: 'µs',
      min: 0,
      max: 1e9,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    time: f.text({ label: 'Transfer time' }),
    seconds: f.number({ label: 'Transfer time in seconds', unit: 's' }),
    throughput: f.number({ label: 'Usable throughput', unit: 'bytes/s' }),
    goodput: f.number({ label: 'Usable bit rate', unit: 'bit/s' }),
    efficiency: f.percent({ label: 'Efficiency', decimals: 1 }),
    frameBits: f.number({
      label: 'Bit times per character',
      unit: 'bits',
      follows: { kind: { framed: { label: 'Line bits per byte' } } },
    }),
    bitTime: f.number({ label: 'Time per bit', unit: 'µs' }),
    packets: f.optional(f.integer({ label: 'Packets' })),
  },
  compute: (i) => {
    check(
      i.packet !== null || (i.header === 0 && i.gap === 0),
      'Give a payload per packet to count packet overhead.',
      'packet',
    );
    const uart = i.kind === 'uart';
    const stop = { one: 1, oneHalf: 1.5, two: 2 }[i.stopBits];
    const code = {
      none: 1,
      b8b10: 8 / 10,
      b4b5: 4 / 5,
      b64b66: 64 / 66,
      b128b130: 128 / 130,
      manchester: 0.5,
    }[i.coding];
    const bits = uart ? 1 + i.dataBits + (i.parity ? 1 : 0) + stop : 8 / code;
    const useful = uart ? i.dataBits : 8;
    const perChar = bits / i.rate;
    const gap = i.gap / 1e6;
    const packets = i.packet === null ? null : up(i.size / i.packet);
    const seconds = (i.size + (packets ?? 0) * i.header) * perChar + (packets ?? 0) * gap;
    const throughput =
      i.packet === null ? 1 / perChar : i.packet / ((i.packet + i.header) * perChar + gap);
    const goodput = throughput * useful;
    return {
      time: spanText(seconds),
      seconds,
      throughput,
      goodput,
      efficiency: (goodput / i.rate) * 100,
      frameBits: bits,
      bitTime: 1e6 / i.rate,
      packets,
    };
  },
  examples: [
    {
      title: 'Firmware upload at 115200 8N1',
      inputs: { rate: 115200, size: 262144 },
      outputs: { throughput: 11520, seconds: 22.7555556, efficiency: 80, frameBits: 10 },
    },
    {
      title: 'Modbus RTU at 9600 8E1',
      inputs: { rate: 9600, size: 960, parity: true },
      outputs: { frameBits: 11, throughput: 872.727273, seconds: 1.1 },
    },
    {
      title: '7 data bits and 2 stop bits',
      inputs: { rate: 1100, size: 100, dataBits: 7, parity: true, stopBits: 'two' },
      outputs: { frameBits: 11, throughput: 100, goodput: 700, seconds: 1 },
    },
    {
      title: 'SPI flash read in pages',
      inputs: { kind: 'framed', rate: 8000000, size: 1000, packet: 250, header: 4, gap: 46 },
      outputs: { packets: 4, seconds: 0.0012, throughput: 833333.333 },
    },
    {
      title: '8b/10b link at 1.25 Gbit/s',
      inputs: { kind: 'framed', rate: 1250000000, size: 125000000, coding: 'b8b10' },
      outputs: { throughput: 125000000, seconds: 1, efficiency: 80 },
    },
  ],
  refusals: [{ inputs: { rate: 9600, size: 10, header: 4 }, message: 'payload per packet' }],
});
