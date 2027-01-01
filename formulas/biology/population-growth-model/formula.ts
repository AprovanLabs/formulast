import { check, defineFormula, f, steps } from 'formulast';
import { need, openstax } from '../_shared/common';

export default defineFormula({
  title: 'Population growth model',
  summary: 'Projects a population over time with the exponential or logistic growth model.',
  about:
    'Exponential growth assumes unlimited resources, so the population multiplies by the same factor in every period. Logistic growth slows as numbers near the carrying capacity K, grows fastest at K/2, and falls back toward K from above. The rate r is births minus deaths per individual per unit of time, in whatever unit you use for time. Both are smooth, continuous models that leave out age structure, delays, migration, and chance, so they describe trends better than they forecast.',
  tags: [
    'population growth',
    'logistic growth',
    'exponential growth',
    'carrying capacity',
    'doubling time',
    'ecology',
    'growth rate',
    'verhulst',
  ],
  equation:
    'exponential: N(t) = N₀ e^(rt)\nlogistic: N(t) = K ÷ [1 + ((K − N₀) ÷ N₀) e^(−rt)]\ndoubling time = ln 2 ÷ r\nfastest logistic growth = rK ÷ 4 at t = ln((K − N₀) ÷ N₀) ÷ r',
  sources: [
    openstax(
      '45.3 Environmental Limits to Population Growth',
      '45-3-environmental-limits-to-population-growth',
    ),
  ],
  inputs: {
    model: f.choice({
      label: 'Model',
      default: 'logistic',
      options: { logistic: 'Logistic', exponential: 'Exponential' },
    }),
    start: f.number({ label: 'Starting population (N₀)', min: 0.001, max: 1e12 }),
    r: f.number({
      label: 'Growth rate per unit time (r)',
      min: -10,
      max: 10,
      help: 'For 5% per year, enter 0.05.',
    }),
    capacity: f.optional(
      f.number({
        label: 'Carrying capacity (K)',
        min: 0.001,
        max: 1e12,
        when: { model: 'logistic' },
      }),
    ),
    time: f.number({
      label: 'Time span',
      min: 0.001,
      max: 100000,
      help: 'In the same unit as the growth rate.',
    }),
  },
  outputs: {
    final: f.number({ label: 'Population at the end', decimals: 1 }),
    rate: f.number({ label: 'Growth per unit time at the end', decimals: 2 }),
    doubling: f.optional(f.number({ label: 'Doubling time without limits', decimals: 2 })),
    halving: f.optional(f.number({ label: 'Halving time', decimals: 2 })),
    peak: f.optional(f.number({ label: 'Fastest possible growth', decimals: 2 })),
    half: f.optional(f.number({ label: 'Time to reach half of capacity', decimals: 2 })),
    curve: f.table({
      label: 'Over time',
      columns: {
        t: f.number({ label: 'Time', decimals: 2 }),
        n: f.number({ label: 'Population', decimals: 1 }),
      },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 't', y: ['n'], title: 'Population over time' },
  compute: ({ model, start, r, capacity, time }) => {
    const logistic = model === 'logistic';
    const k = logistic ? need(capacity, 'the carrying capacity', 'capacity') : 0;
    if (logistic)
      check(
        r > 0,
        'Logistic growth needs a rate above zero. Use the exponential model for decline.',
        'r',
      );
    else
      check(
        r * time <= 60,
        'Growth this large overflows. Shorten the time span or lower the rate.',
        'time',
      );
    const at = (t: number) =>
      logistic ? k / (1 + ((k - start) / start) * Math.exp(-r * t)) : start * Math.exp(r * t);
    const final = at(time);
    return {
      final,
      rate: r * final * (logistic ? 1 - final / k : 1),
      doubling: r > 0 ? Math.LN2 / r : null,
      halving: r < 0 ? -Math.LN2 / r : null,
      peak: logistic ? (r * k) / 4 : null,
      half: logistic && start < k / 2 ? Math.log((k - start) / start) / r : null,
      curve: steps(0, time, 51).map((t) => ({ t, n: at(t) })),
    };
  },
  examples: [
    {
      title: 'Deer filling an island',
      inputs: { start: 20, r: 0.3, capacity: 500, time: 25 },
      outputs: {
        final: 493.4499333,
        rate: 1.939277984,
        doubling: 2.310490602,
        peak: 37.5,
        half: 10.59351277,
      },
    },
    {
      title: 'Exponential growth',
      inputs: { model: 'exponential', start: 100, r: 0.1, time: 10 },
      outputs: { final: 271.8281828, rate: 27.18281828, doubling: 6.931471806 },
    },
    {
      title: 'Declining population',
      inputs: { model: 'exponential', start: 800, r: -0.05, time: 20 },
      outputs: { final: 294.3035529, halving: 13.86294361 },
    },
    {
      title: 'Starting above capacity',
      inputs: { start: 1500, r: 0.2, capacity: 1000, time: 5 },
      outputs: { final: 1139.765422, rate: -31.85995909, doubling: 3.465735903, peak: 50 },
    },
  ],
  refusals: [{ inputs: { start: 10, r: -0.1, capacity: 100, time: 5 }, message: 'above zero' }],
});
