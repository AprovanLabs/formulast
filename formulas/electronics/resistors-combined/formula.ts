import { defineFormula, f, sum } from 'formulast';
import { given } from '../_shared/parts';

export default defineFormula({
  title: 'Series and parallel resistors',
  summary: 'Combines any number of resistors wired in series or in parallel.',
  about:
    'Resistors in series add up. In parallel, the total is always below the smallest one. Add a supply voltage to see the total current and how voltage, current, and heat split across each resistor. For a mixed network, combine one group at a time and feed its total into the next.',
  tags: [
    'series',
    'parallel',
    'equivalent resistance',
    'resistor',
    'total resistance',
    'circuit',
    "ohm's law",
    'how to find total resistance',
  ],
  equation: 'series: R = R₁ + R₂ + … + Rₙ\nparallel: 1/R = 1/R₁ + 1/R₂ + … + 1/Rₙ',
  inputs: {
    resistors: f.list({
      label: 'Resistors',
      of: f.number({ label: 'Resistance', unit: 'Ω', min: 0.001, max: 1e10 }),
      min: 1,
      max: 100,
    }),
    wiring: f.choice({
      label: 'Wiring',
      default: 'parallel',
      options: { parallel: 'Parallel', series: 'Series' },
    }),
    supply: given('Supply voltage', 'V', 0, 1e5, 'Optional. Shows current and power.'),
  },
  outputs: {
    total: f.number({ label: 'Total resistance', unit: 'Ω' }),
    series: f.number({ label: 'If all in series', unit: 'Ω' }),
    parallel: f.number({ label: 'If all in parallel', unit: 'Ω' }),
    current: f.optional(f.number({ label: 'Total current', unit: 'mA' })),
    power: f.optional(f.number({ label: 'Total power', unit: 'W' })),
    each: f.table({
      label: 'Each resistor',
      columns: {
        resistance: f.number({ label: 'Resistance', unit: 'Ω' }),
        share: f.percent({ label: 'Share of power', decimals: 1 }),
        volts: f.optional(f.number({ label: 'Voltage', unit: 'V' })),
        milliamps: f.optional(f.number({ label: 'Current', unit: 'mA' })),
        watts: f.optional(f.number({ label: 'Power', unit: 'W' })),
      },
    }),
  },
  compute: ({ resistors, wiring, supply }) => {
    const series = sum(resistors);
    const parallel = 1 / sum(resistors.map((r) => 1 / r));
    const inSeries = wiring === 'series';
    const total = inSeries ? series : parallel;
    const amps = supply === null ? null : supply / total;
    return {
      total,
      series,
      parallel,
      current: amps === null ? null : amps * 1000,
      power: amps === null ? null : amps * supply!,
      each: resistors.map((r) => {
        const i = amps === null ? null : inSeries ? amps : supply! / r;
        return {
          resistance: r,
          share: 100 * (inSeries ? r / series : parallel / r),
          volts: i === null ? null : inSeries ? i * r : supply,
          milliamps: i === null ? null : i * 1000,
          watts: i === null ? null : i * i * r,
        };
      }),
    };
  },
  examples: [
    {
      title: 'Three in parallel on 12 V',
      inputs: { resistors: [100, 220, 330], supply: 12 },
      outputs: {
        total: 56.8965517,
        series: 650,
        current: 210.909091,
        power: 2.53090909,
        each: [{ milliamps: 120, watts: 1.44 }, {}, {}],
      },
    },
    {
      title: 'Two in series',
      inputs: { resistors: [1000, 3000], wiring: 'series', supply: 8 },
      outputs: {
        total: 4000,
        current: 2,
        each: [
          { volts: 2, share: 25 },
          { volts: 6, share: 75 },
        ],
      },
    },
    {
      title: 'Equal pair',
      inputs: { resistors: [470, 470] },
      outputs: { total: 235, current: null },
    },
  ],
});
