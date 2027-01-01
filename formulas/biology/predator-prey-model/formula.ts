import { check, defineFormula, f } from 'formulast';
import { openstax } from '../_shared/common';

const ROWS = 150;
const MAX_STEPS = 6000;

export default defineFormula({
  title: 'Predator-prey model',
  summary:
    'Simulates the repeating rise and fall of predators and prey with the Lotka-Volterra equations.',
  about:
    'Prey multiply freely until predators eat them, and predators grow only by eating prey. The two populations chase each other in closed cycles, with predator peaks trailing prey peaks. The balance point is where neither would change. Large swings stretch each cycle beyond the small-cycle period. All rates share one time unit. The model ignores crowding among prey, limits on how much a predator can eat, and chance, so real cycles such as those of hares and lynx are messier and usually damped.',
  tags: [
    'predator prey',
    'lotka volterra',
    'population cycles',
    'lynx and hare',
    'ecology',
    'population dynamics',
    'predation',
  ],
  equation:
    'dN/dt = αN − βNP\ndP/dt = δNP − γP\nbalance: N* = γ ÷ δ, P* = α ÷ β\nsmall-cycle period = 2π ÷ √(αγ)',
  sources: [
    openstax('45.6 Community Ecology', '45-6-community-ecology'),
    {
      title:
        'Volterra, V. (1926). Fluctuations in the abundance of a species considered mathematically. Nature 118:558–560',
    },
  ],
  inputs: {
    prey: f.number({ label: 'Starting prey (N)', min: 0.01, max: 1e6 }),
    predators: f.number({ label: 'Starting predators (P)', min: 0.01, max: 1e6 }),
    alpha: f.number({ label: 'Prey growth rate (α)', min: 0.001, max: 100, default: 1.1 }),
    beta: f.number({ label: 'Predation rate (β)', min: 0.000001, max: 100, default: 0.4 }),
    delta: f.number({
      label: 'Predator growth per prey (δ)',
      min: 0.000001,
      max: 100,
      default: 0.1,
    }),
    gamma: f.number({ label: 'Predator death rate (γ)', min: 0.001, max: 100, default: 0.4 }),
    time: f.number({ label: 'Time span', min: 0.01, max: 100000, default: 30 }),
  },
  outputs: {
    period: f.optional(f.number({ label: 'Length of one cycle', decimals: 2 })),
    smallPeriod: f.number({ label: 'Period of small cycles', decimals: 2 }),
    preyBalance: f.number({ label: 'Prey at balance', decimals: 2 }),
    predBalance: f.number({ label: 'Predators at balance', decimals: 2 }),
    preyPeak: f.number({ label: 'Most prey', decimals: 1 }),
    predPeak: f.number({ label: 'Most predators', decimals: 1 }),
    preyEnd: f.number({ label: 'Prey at the end', decimals: 2 }),
    predEnd: f.number({ label: 'Predators at the end', decimals: 2 }),
    curve: f.table({
      label: 'Over time',
      columns: {
        t: f.number({ label: 'Time', decimals: 2 }),
        n: f.number({ label: 'Prey', decimals: 2 }),
        p: f.number({ label: 'Predators', decimals: 2 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 't',
    y: ['n', 'p'],
    title: 'Prey and predators over time',
  },
  compute: ({ prey, predators, alpha: a, beta: b, delta: d, gamma: g, time }) => {
    const smallPeriod = (2 * Math.PI) / Math.sqrt(a * g);
    check(
      time / smallPeriod <= 25,
      `That covers more than 25 cycles. Use a time span under ${Number((25 * smallPeriod).toPrecision(3))}.`,
      'time',
    );
    // Integrate the logarithms with fourth-order Runge-Kutta so populations stay positive.
    const energy = (u: number, v: number) => d * Math.exp(u) - g * u + b * Math.exp(v) - a * v;
    let u = Math.log(prey);
    let v = Math.log(predators);
    const e0 = energy(u, v);
    let x = prey;
    let y = predators;
    let preyPeak = x;
    let predPeak = y;
    const curve = [{ t: 0, n: x, p: y }];
    const span = time / ROWS;
    let steps = 0;
    let first = -1;
    let last = -1;
    let peaks = 0;
    const tooWild =
      'These swings are too extreme to simulate. Start closer to the balance point or shorten the time span.';
    for (let row = 0; row < ROWS; row++) {
      let done = 0;
      while (done < span) {
        check(++steps <= MAX_STEPS, tooWild, 'time');
        const k1u = a - b * y;
        const k1v = d * x - g;
        const speed = Math.max(Math.abs(k1u), Math.abs(k1v), b * y, d * x, a, g);
        const h = Math.min(span - done, 0.1 / speed);
        const k2u = a - b * Math.exp(v + (h / 2) * k1v);
        const k2v = d * Math.exp(u + (h / 2) * k1u) - g;
        const k3u = a - b * Math.exp(v + (h / 2) * k2v);
        const k3v = d * Math.exp(u + (h / 2) * k2u) - g;
        const k4u = a - b * Math.exp(v + h * k3v);
        const k4v = d * Math.exp(u + h * k3u) - g;
        u += (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
        v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
        x = Math.exp(u);
        y = Math.exp(v);
        const end = a - b * y;
        if (k1u > 0 && end <= 0) {
          last = row * span + done + (h * k1u) / (k1u - end);
          if (peaks++ === 0) first = last;
        }
        if (x > preyPeak) preyPeak = x;
        if (y > predPeak) predPeak = y;
        done = h >= span - done ? span : done + h;
      }
      curve.push({ t: row === ROWS - 1 ? time : (row + 1) * span, n: x, p: y });
    }
    check(Math.abs(energy(u, v) - e0) <= 0.01 * (a + g) && x > 0 && y > 0, tooWild, 'time');
    return {
      period: peaks > 1 ? (last - first) / (peaks - 1) : null,
      smallPeriod,
      preyBalance: g / d,
      predBalance: a / b,
      preyPeak,
      predPeak,
      preyEnd: x,
      predEnd: y,
      curve,
    };
  },
  examples: [
    {
      title: 'Classic cycle',
      inputs: { prey: 10, predators: 5 },
      outputs: {
        preyEnd: 6.09,
        predEnd: 0.969,
        preyPeak: 13.676,
        predPeak: 6.155,
        period: 10.789,
        preyBalance: 4,
        predBalance: 2.75,
      },
      tolerance: 0.01,
    },
    {
      title: 'Hares and lynx',
      inputs: {
        prey: 40,
        predators: 9,
        alpha: 0.1,
        beta: 0.02,
        delta: 0.01,
        gamma: 0.1,
        time: 200,
      },
      outputs: {
        preyEnd: 0.869,
        predEnd: 2.068,
        preyPeak: 42.8,
        predPeak: 21.4,
        period: 83.09,
        smallPeriod: 62.83,
      },
      tolerance: 0.05,
    },
    {
      title: 'Resting at balance',
      inputs: { prey: 4, predators: 2.75 },
      outputs: { preyEnd: 4, predEnd: 2.75, period: null },
    },
  ],
  refusals: [{ inputs: { prey: 10, predators: 5, time: 1000 }, message: '25 cycles' }],
});
