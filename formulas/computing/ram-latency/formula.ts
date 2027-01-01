import { defineFormula, f } from 'formulast';

const ns = (cycles: number, rate: number) => (cycles * 2000) / rate;
const timing = (label: string, help: string) =>
  f.optional(f.number({ label, help, unit: 'cycles', min: 1, max: 1000 }));

export default defineFormula({
  title: 'RAM latency',
  summary: 'Converts a memory kit’s data rate and CAS latency into true latency in nanoseconds.',
  about:
    'CAS latency is counted in clock cycles, so a higher number on faster memory can still be quicker. Double data rate memory moves two transfers per clock, which makes one cycle last 2000 ÷ MT/s nanoseconds. The result is the delay of the memory chips alone. Real access time also includes the memory controller and caches. Peak bandwidth assumes 64 data bits per channel, the width of one desktop DDR4 or DDR5 module.',
  tags: [
    'cas latency',
    'true latency',
    'ddr4',
    'ddr5',
    'memory timings',
    'cl',
    'first word latency',
    'memory bandwidth',
    'is cl30 faster than cl36',
  ],
  equation:
    'cycle time (ns) = 2000 ÷ MT/s\nlatency (ns) = cycles × 2000 ÷ MT/s\nbandwidth (GB/s) = MT/s × 8 × channels ÷ 1000',
  inputs: {
    rate: f.number({
      label: 'Data rate',
      unit: 'MT/s',
      min: 100,
      max: 100000,
      step: 200,
      help: 'The speed on the box, such as 6000 for DDR5-6000.',
    }),
    cl: f.number({ label: 'CAS latency (CL)', unit: 'cycles', min: 1, max: 1000 }),
    trcd: timing('tRCD', 'Row to column delay, the second number in 30-36-36-76.'),
    trp: timing('tRP', 'Row precharge time, the third number.'),
    tras: timing('tRAS', 'Row active time, the fourth number.'),
    channels: f.integer({ label: 'Memory channels', min: 1, max: 64, default: 2, advanced: true }),
  },
  outputs: {
    latency: f.number({ label: 'True CAS latency', unit: 'ns', decimals: 2 }),
    cycle: f.number({ label: 'Clock cycle', unit: 'ns', decimals: 3 }),
    clock: f.number({ label: 'Clock frequency', unit: 'MHz' }),
    rcd: f.optional(f.number({ label: 'tRCD', unit: 'ns', decimals: 2 })),
    rp: f.optional(f.number({ label: 'tRP', unit: 'ns', decimals: 2 })),
    ras: f.optional(f.number({ label: 'tRAS', unit: 'ns', decimals: 2 })),
    closed: f.optional(
      f.number({ label: 'Access to a closed row', unit: 'ns', decimals: 2, help: 'tRCD + CL.' }),
    ),
    conflict: f.optional(
      f.number({
        label: 'Access after a row conflict',
        unit: 'ns',
        decimals: 2,
        help: 'tRP + tRCD + CL.',
      }),
    ),
    bandwidth: f.number({ label: 'Peak bandwidth', unit: 'GB/s', decimals: 1 }),
  },
  compute: (i) => {
    const t = (c: number | null) => (c === null ? null : ns(c, i.rate));
    return {
      latency: ns(i.cl, i.rate),
      cycle: ns(1, i.rate),
      clock: i.rate / 2,
      rcd: t(i.trcd),
      rp: t(i.trp),
      ras: t(i.tras),
      closed: i.trcd === null ? null : ns(i.trcd + i.cl, i.rate),
      conflict: i.trcd === null || i.trp === null ? null : ns(i.trp + i.trcd + i.cl, i.rate),
      bandwidth: (i.rate * 8 * i.channels) / 1000,
    };
  },
  examples: [
    {
      title: 'DDR5-6000 CL30',
      inputs: { rate: 6000, cl: 30, trcd: 36, trp: 36, tras: 76 },
      outputs: {
        latency: 10,
        rcd: 12,
        rp: 12,
        closed: 22,
        conflict: 34,
        bandwidth: 96,
        clock: 3000,
      },
    },
    {
      title: 'DDR4-3200 CL16',
      inputs: { rate: 3200, cl: 16 },
      outputs: { latency: 10, cycle: 0.625, bandwidth: 51.2, rcd: null },
    },
    {
      title: 'DDR4-2400 CL17',
      inputs: { rate: 2400, cl: 17, channels: 1 },
      outputs: { latency: 14.1666667, bandwidth: 19.2 },
    },
    {
      title: 'DDR3-1600 CL11',
      inputs: { rate: 1600, cl: 11 },
      outputs: { latency: 13.75, cycle: 1.25 },
    },
  ],
});
