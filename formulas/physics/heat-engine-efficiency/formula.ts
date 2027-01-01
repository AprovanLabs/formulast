import { check, defineFormula, f } from 'formulast';
import { textbook } from '../_shared/mechanics';

export default defineFormula({
  title: 'Heat engine efficiency',
  summary:
    'Finds the Carnot limit and actual performance of a heat engine, refrigerator, or heat pump.',
  about:
    'The temperatures of the hot and cold sides cap how well any heat engine, refrigerator, or heat pump can perform. That cap is the Carnot limit. Engines are rated by efficiency, and refrigerators and heat pumps by coefficient of performance, the heat moved per unit of work. Add measured energy flows, in any one unit such as joules or watts, to compare a real machine with the limit. The reservoirs are assumed to stay at fixed temperatures.',
  tags: [
    'carnot efficiency',
    'carnot cycle',
    'heat engine',
    'coefficient of performance',
    'cop',
    'thermal efficiency',
    'refrigerator',
    'heat pump',
    'second law',
  ],
  equation:
    'engine: η = W ÷ Qₕ ≤ 1 − T꜀ ÷ Tₕ\nrefrigerator: COP = Q꜀ ÷ W ≤ T꜀ ÷ (Tₕ − T꜀)\nheat pump: COP = Qₕ ÷ W ≤ Tₕ ÷ (Tₕ − T꜀)\nQₕ = Q꜀ + W, temperatures in kelvin',
  sources: [
    textbook(2, '4-5-the-carnot-cycle', 'The Carnot Cycle'),
    textbook(2, '4-3-refrigerators-and-heat-pumps', 'Refrigerators and Heat Pumps'),
  ],
  headline: { device: { fridge: 'carnotCop', pump: 'carnotCop' } },
  inputs: {
    device: f.choice({
      label: 'Device',
      default: 'engine',
      options: {
        engine: 'Heat engine',
        fridge: 'Refrigerator or air conditioner',
        pump: 'Heat pump',
      },
    }),
    hot: f.number({ label: 'Hot side temperature', unit: '°C', min: -272, max: 1e6 }),
    cold: f.number({ label: 'Cold side temperature', unit: '°C', min: -273, max: 1e6 }),
    heat: f.optional(
      f.number({
        label: 'Heat taken from the hot side',
        min: 1e-9,
        max: 1e15,
        help: 'Optional. Energy or power in any unit shared with the work.',
        follows: {
          device: {
            fridge: { label: 'Heat removed from the cold side' },
            pump: { label: 'Heat delivered to the hot side' },
          },
        },
      }),
    ),
    work: f.optional(
      f.number({
        label: 'Work output',
        min: 1e-9,
        max: 1e15,
        help: 'Optional. Same unit as the heat.',
        follows: { device: { fridge: { label: 'Work input' }, pump: { label: 'Work input' } } },
      }),
    ),
  },
  outputs: {
    carnot: f.optional(f.percent({ label: 'Carnot efficiency limit', decimals: 1 })),
    carnotCop: f.optional(f.number({ label: 'Carnot COP limit', decimals: 2 })),
    actual: f.optional(f.percent({ label: 'Actual efficiency', decimals: 1 })),
    actualCop: f.optional(f.number({ label: 'Actual COP', decimals: 2 })),
    share: f.optional(f.percent({ label: 'Share of the Carnot limit', decimals: 1 })),
    other: f.optional(
      f.number({
        label: 'Heat rejected to the cold side',
        follows: {
          device: {
            fridge: { label: 'Heat rejected to the hot side' },
            pump: { label: 'Heat drawn from the cold side' },
          },
        },
      }),
    ),
    idealWork: f.optional(
      f.number({
        label: 'Most work possible from this heat',
        follows: {
          device: {
            fridge: { label: 'Least work possible for this heat' },
            pump: { label: 'Least work possible for this heat' },
          },
        },
      }),
    ),
    hotK: f.number({ label: 'Hot side in kelvin', unit: 'K', decimals: 2 }),
    coldK: f.number({ label: 'Cold side in kelvin', unit: 'K', decimals: 2 }),
  },
  compute: ({ device, hot, cold, heat, work }) => {
    check(hot > cold, 'The hot side must be warmer than the cold side.', 'hot');
    check(work === null || heat !== null, 'Enter the heat as well as the work.', 'heat');
    const Th = hot + 273.15;
    const Tc = cold + 273.15;
    const engine = device === 'engine';
    const limit = engine ? (Th - Tc) / Th : (device === 'fridge' ? Tc : Th) / (Th - Tc);
    let real: number | null = null;
    let other: number | null = null;
    if (heat !== null && work !== null) {
      real = engine ? work / heat : heat / work;
      check(
        real <= limit * (1 + 1e-9),
        'These flows beat the Carnot limit for these temperatures. Check the values.',
        'work',
      );
      other = device === 'fridge' ? heat + work : heat - work;
    }
    return {
      carnot: engine ? 100 * limit : null,
      carnotCop: engine ? null : limit,
      actual: engine && real !== null ? 100 * real : null,
      actualCop: engine ? null : real,
      share: real === null ? null : (100 * real) / limit,
      other,
      idealWork: heat === null ? null : engine ? heat * limit : heat / limit,
      hotK: Th,
      coldK: Tc,
    };
  },
  examples: [
    {
      title: 'Steam power plant',
      inputs: { hot: 550, cold: 30, heat: 1000, work: 380 },
      outputs: { carnot: 63.1719614, actual: 38, other: 620 },
    },
    {
      title: 'Household refrigerator',
      inputs: { device: 'fridge', hot: 25, cold: -18, heat: 300, work: 100 },
      outputs: { carnotCop: 5.93372093, actualCop: 3, other: 400 },
    },
    {
      title: 'Heat pump on a cold day',
      inputs: { device: 'pump', hot: 21, cold: -5, heat: 9, work: 3 },
      outputs: { carnotCop: 11.3134615, actualCop: 3, other: 6 },
    },
    {
      title: 'Limit only',
      inputs: { hot: 226.85, cold: 26.85 },
      outputs: { carnot: 40, actual: null },
    },
  ],
  refusals: [
    { inputs: { hot: 100, cold: 20, heat: 100, work: 50 }, message: 'Carnot limit' },
    { inputs: { hot: 10, cold: 20 }, message: 'warmer' },
  ],
});
