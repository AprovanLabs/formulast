import { check, defineFormula, f, formatNumber, sum } from 'formulast';

const series = (zs: number[]) => sum(zs);
const parallel = (zs: number[]) => 1 / sum(zs.map((z) => 1 / z));
const ohms = (z: number) => `${formatNumber(Number(z.toPrecision(4)))} Ω`;

export default defineFormula({
  title: 'Speaker wiring',
  summary: 'Finds the total impedance and power split of speakers wired in series or parallel.',
  about:
    'List the nominal impedance of each speaker on one amplifier channel. For dual voice coil speakers, enter one coil’s impedance; the two coils of each speaker are joined first, then the speakers are joined. Mixed layouts take speakers in the order listed. Each speaker is treated as a fixed resistance. In series the higher impedance takes more power, and in parallel the lower one does. Real impedance varies with frequency, so mixed speakers, especially in series, can split power differently. Enter the power the amplifier delivers into this load. For 70 V or 100 V lines, add up the transformer taps instead.',
  tags: [
    'speaker wiring',
    'speaker impedance',
    'ohm load',
    'series parallel',
    'subwoofer wiring',
    'dual voice coil',
    'car audio',
    'speaker',
    'what ohm load will i get',
  ],
  equation:
    'series: Z = Z₁ + Z₂ + …; share = Zᵢ ÷ Z\nparallel: 1 ÷ Z = 1 ÷ Z₁ + 1 ÷ Z₂ + …; share = Z ÷ Zᵢ\nV = √(P × Z), I = √(P ÷ Z)',
  sources: [
    {
      title: 'DIY Audio & Video, Speaker and amplifier wiring guide',
      url: 'https://www.diyaudioandvideo.com/Guide/SpeakerAmplifierWiring/',
    },
    {
      title: 'OpenStax University Physics Vol. 2, Resistors in Series and Parallel',
      url: 'https://openstax.org/books/university-physics-volume-2/pages/10-2-resistors-in-series-and-parallel',
    },
  ],
  caution:
    'Driving a load below the amplifier’s minimum rating can overheat or damage it. Check the manual, especially for bridged channels.',
  inputs: {
    speakers: f.list({
      label: 'Speaker impedances',
      of: f.number({ label: 'Impedance', unit: 'Ω', min: 0.5, max: 64 }),
      min: 1,
      max: 16,
      help: 'One value in ohms for each speaker on the channel.',
    }),
    wiring: f.choice({
      label: 'Wiring between speakers',
      options: {
        parallel: 'Parallel',
        series: 'Series',
        seriesParallel: 'Series strings in parallel',
        parallelSeries: 'Parallel groups in series',
      },
      default: 'parallel',
    }),
    perGroup: f.integer({
      label: 'Speakers in each string or group',
      min: 1,
      max: 16,
      default: 2,
      when: { wiring: ['seriesParallel', 'parallelSeries'] },
    }),
    coils: f.choice({
      label: 'Voice coils',
      options: {
        single: 'Single coil',
        series: 'Dual coil, wired in series',
        parallel: 'Dual coil, wired in parallel',
      },
      default: 'single',
    }),
    power: f.optional(
      f.number({
        label: 'Amplifier power into this load',
        unit: 'W',
        min: 1,
        max: 50000,
        help: 'Optional. Shows watts per speaker.',
      }),
    ),
    minimum: f.number({
      label: 'Amplifier’s minimum load',
      unit: 'Ω',
      min: 0.25,
      max: 32,
      default: 4,
    }),
  },
  outputs: {
    total: f.number({ label: 'Total impedance', unit: 'Ω', decimals: 2 }),
    verdict: f.text({ label: 'Against the minimum load' }),
    each: f.optional(f.number({ label: 'Each speaker with coils joined', unit: 'Ω', decimals: 2 })),
    volts: f.optional(f.number({ label: 'Amplifier voltage, RMS', unit: 'V', decimals: 1 })),
    amps: f.optional(f.number({ label: 'Amplifier current, RMS', unit: 'A', decimals: 2 })),
    balance: f.optional(f.text({ label: 'Balance' })),
    split: f.table({
      label: 'Power split',
      columns: {
        speaker: f.integer({ label: 'Speaker' }),
        group: f.optional(f.integer({ label: 'Group' })),
        impedance: f.number({ label: 'Impedance', unit: 'Ω', decimals: 2 }),
        share: f.percent({ label: 'Share', decimals: 1 }),
        watts: f.optional(f.number({ label: 'Power', unit: 'W', decimals: 1 })),
      },
    }),
    options: f.list({ label: 'Other ways to wire these', of: f.text({ label: 'Option' }) }),
  },
  compute: ({ speakers, wiring, perGroup, coils, power, minimum }) => {
    const k = coils === 'series' ? 2 : coils === 'parallel' ? 0.5 : 1;
    const zs = speakers.map((z) => z * k);
    const n = zs.length;
    const mixed = wiring === 'seriesParallel' || wiring === 'parallelSeries';
    check(
      !mixed || n % perGroup === 0,
      `${n} speakers don’t divide evenly into groups of ${perGroup}.`,
      'perGroup',
    );
    const size = mixed ? perGroup : n;
    const innerSeries = wiring === 'series' || wiring === 'seriesParallel';
    const inner = innerSeries ? series : parallel;
    const outer = innerSeries ? parallel : series;

    const groups: number[][] = [];
    for (let i = 0; i < n; i += size) groups.push(zs.slice(i, i + size));
    const gz = groups.map(inner);
    const total = outer(gz);
    const part = (z: number, whole: number, inSeries: boolean) =>
      inSeries ? z / whole : whole / z;
    const shares = groups.flatMap((g, j) =>
      g.map((z) => part(gz[j], total, !innerSeries) * part(z, gz[j], innerSeries)),
    );

    const options: string[] = [];
    const offer = (name: string, z: number) =>
      options.push(`${name}: ${ohms(z)}${z < minimum - 1e-9 ? ' (below minimum)' : ''}`);
    if (n > 1) {
      if (wiring !== 'parallel') offer('All in parallel', parallel(zs));
      if (wiring !== 'series') offer('All in series', series(zs));
      for (let m = 2; m < n; m++) {
        if (n % m || (wiring === 'seriesParallel' && m === perGroup)) continue;
        const strings: number[] = [];
        for (let i = 0; i < n; i += m) strings.push(series(zs.slice(i, i + m)));
        offer(`${n / m} series strings of ${m} in parallel`, parallel(strings));
      }
    }
    const same = zs.every((z) => z === zs[0]);
    const ratio = Math.max(...shares) / Math.min(...shares);
    return {
      total,
      verdict:
        total < minimum - 1e-9
          ? `Below the ${ohms(minimum)} minimum`
          : `At or above the ${ohms(minimum)} minimum`,
      each: coils !== 'single' && same ? zs[0] : null,
      volts: power === null ? null : Math.sqrt(power * total),
      amps: power === null ? null : Math.sqrt(power / total),
      balance:
        ratio > 1.001
          ? `Uneven: one speaker takes ${formatNumber(ratio, { decimals: 2 })}× the power of another`
          : null,
      split: zs.map((z, i) => ({
        speaker: i + 1,
        group: mixed ? Math.floor(i / size) + 1 : null,
        impedance: z,
        share: shares[i] * 100,
        watts: power === null ? null : power * shares[i],
      })),
      options,
    };
  },
  examples: [
    {
      title: 'Four speakers in series-parallel',
      inputs: {
        speakers: [8, 8, 8, 8],
        wiring: 'seriesParallel',
        perGroup: 2,
        power: 400,
      },
      outputs: {
        total: 8.0,
        split: [
          {
            share: 25.0,
            watts: 100.0,
          },
          {
            share: 25.0,
            watts: 100.0,
          },
          {
            share: 25.0,
            watts: 100.0,
          },
          {
            share: 25.0,
            watts: 100.0,
          },
        ],
        volts: 56.56854249,
        amps: 7.071067812,
      },
    },
    {
      title: 'Mismatched cabinets in parallel',
      inputs: {
        speakers: [8, 4],
        power: 300,
      },
      outputs: {
        total: 2.666666667,
        split: [
          {
            share: 33.33333333,
            watts: 100.0,
          },
          {
            share: 66.66666667,
            watts: 200.0,
          },
        ],
        volts: 28.28427125,
        amps: 10.60660172,
      },
    },
    {
      title: 'Two 4 Ω speakers in series',
      inputs: {
        speakers: [4, 4],
        wiring: 'series',
        power: 100,
      },
      outputs: {
        total: 8.0,
        split: [
          {
            share: 50.0,
            watts: 50.0,
          },
          {
            share: 50.0,
            watts: 50.0,
          },
        ],
        volts: 28.28427125,
        amps: 3.535533906,
      },
    },
    {
      title: 'Two dual 4 Ω subwoofers',
      inputs: {
        speakers: [4, 4],
        coils: 'series',
        power: 1000,
        minimum: 2,
      },
      outputs: {
        total: 4.0,
        split: [
          {
            share: 50.0,
            watts: 500.0,
          },
          {
            share: 50.0,
            watts: 500.0,
          },
        ],
        volts: 63.2455532,
        amps: 15.8113883,
      },
    },
    {
      title: 'Parallel pairs in series',
      inputs: {
        speakers: [4, 8, 8, 8],
        wiring: 'parallelSeries',
        perGroup: 2,
        coils: 'parallel',
      },
      outputs: {
        total: 3.333333333,
        split: [
          {
            share: 26.66666667,
          },
          {
            share: 13.33333333,
          },
          {
            share: 30.0,
          },
          {
            share: 30.0,
          },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { speakers: [4, 4, 4], wiring: 'seriesParallel', perGroup: 2 }, message: 'evenly' },
  ],
});
