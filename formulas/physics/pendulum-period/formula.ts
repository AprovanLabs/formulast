import { defineFormula, f, radians } from 'formulast';
import { exactly, gravity } from '../_shared/common';

/** Arithmetic-geometric mean. */
function agm(a: number, b: number) {
  for (let i = 0; i < 12; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return a;
}

export default defineFormula({
  title: 'Pendulum period',
  summary:
    'Finds the period of a swinging pendulum from its length, or the length for a chosen period.',
  about:
    'The period is the time for one full swing out and back. It depends on the length from the pivot to the center of the bob and on gravity, and not on the mass. Give a length or a period and leave the other blank. Wide swings take longer than the textbook formula says, so set the release angle to include that. The bob is treated as a point on a weightless string with no drag.',
  tags: [
    'pendulum',
    'period',
    'oscillation',
    'swing',
    'simple harmonic motion',
    'frequency',
    'clock',
    'how long is one swing',
  ],
  equation: 'T₀ = 2π·√(L ÷ g)\nT = T₀ ÷ AGM(1, cos(θ ÷ 2))',
  sources: [
    {
      title:
        'C. G. Carvalhaes and P. Suppes, Approximations for the period of the simple pendulum based on the arithmetic-geometric mean, Am. J. Phys. 76, 1150 (2008)',
    },
  ],
  headline: 'solved',
  solve: { inputs: ['length', 'period'], count: 1 },
  inputs: {
    length: f.optional(f.number({ label: 'Length', unit: 'm', min: 0.001, max: 1e5 })),
    period: f.optional(
      f.number({
        label: 'Period',
        unit: 's',
        min: 0.01,
        max: 1e5,
      }),
    ),
    amplitude: f.number({
      label: 'Release angle',
      unit: '°',
      min: 0,
      max: 170,
      default: 0,
      help: 'Leave at 0 for the small-swing formula.',
    }),
    gravity: gravity(),
  },
  outputs: {
    swingPeriod: f.number({ label: 'Period', unit: 's' }),
    stringLength: f.number({ label: 'Length', unit: 'm' }),
    frequency: f.number({ label: 'Frequency', unit: 'Hz' }),
    perMinute: f.number({ label: 'Full swings per minute', decimals: 1 }),
    slowdown: f.percent({ label: 'Extra time from wide swing', decimals: 2 }),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: ({ length, period, amplitude, gravity: g }) => {
    exactly(1, [length, period], 'Fill in either the length or the period.');
    const k = 1 / agm(1, Math.cos(radians(amplitude) / 2));
    const c = 2 * Math.PI * k;
    const T = period ?? c * Math.sqrt(length! / g);
    const L = length ?? g * (T / c) ** 2;
    return {
      swingPeriod: T,
      stringLength: L,
      frequency: 1 / T,
      perMinute: 60 / T,
      slowdown: (k - 1) * 100,
      solved: length !== null ? 'swingPeriod' : 'stringLength',
    };
  },
  examples: [
    {
      title: 'One-meter pendulum',
      inputs: { length: 1 },
      outputs: { swingPeriod: 2.00641 },
      tolerance: 0.00001,
    },
    {
      title: 'Length for a two-second swing',
      inputs: { period: 2 },
      outputs: { stringLength: 0.993621 },
      tolerance: 0.000001,
    },
    {
      title: 'Released from 60°',
      inputs: { length: 1, amplitude: 60 },
      outputs: { swingPeriod: 2.15324 },
      tolerance: 0.00001,
    },
  ],
  refusals: [{ inputs: {}, message: 'either' }],
});
