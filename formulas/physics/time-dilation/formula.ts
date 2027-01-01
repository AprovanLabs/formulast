import { defineFormula, f, steps } from 'formulast';
import { C } from '../_shared/common';

const gamma = (b: number) => 1 / Math.sqrt((1 - b) * (1 + b));

export default defineFormula({
  title: 'Time dilation',
  summary: 'Finds the Lorentz factor and how much time passes aboard a fast-moving ship.',
  about:
    'In special relativity, a clock moving steadily past you runs slow by the Lorentz factor γ, and lengths along the direction of travel shrink by the same factor. Enter the time measured by the observer at rest. The effect is negligible at everyday speeds and grows sharply above about 90% of light speed. Acceleration and gravity are left out.',
  tags: [
    'time dilation',
    'relativity',
    'lorentz factor',
    'special relativity',
    'length contraction',
    'speed of light',
    'einstein',
    'how much does time slow',
  ],
  equation: 'γ = 1 ÷ √(1 − v²/c²)\nt aboard = t ÷ γ\nL = L₀ ÷ γ',
  inputs: {
    speed: f.percent({ label: 'Speed as a share of light speed', min: 0, max: 99.999999 }),
    time: f.number({
      label: 'Time for the observer at rest',
      unit: 'years',
      min: 0,
      max: 1e12,
      default: 10,
    }),
  },
  outputs: {
    aboard: f.number({ label: 'Time aboard', unit: 'years' }),
    gamma: f.number({ label: 'Lorentz factor γ' }),
    saved: f.number({ label: 'Difference', unit: 'years' }),
    distance: f.number({ label: 'Distance covered', unit: 'light-years' }),
    contracted: f.number({ label: 'Distance measured aboard', unit: 'light-years' }),
    kms: f.number({ label: 'Speed', unit: 'km/s' }),
    curve: f.table({
      label: 'Time aboard by speed',
      columns: {
        speed: f.percent({ label: 'Share of light speed', decimals: 1 }),
        aboard: f.number({ label: 'Time aboard', unit: 'years' }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'speed',
    y: ['aboard'],
    title: 'Time aboard at each speed',
  },
  compute: ({ speed, time }) => {
    const b = speed / 100;
    const g = gamma(b);
    return {
      aboard: time / g,
      gamma: g,
      saved: time * (1 - 1 / g),
      distance: b * time,
      contracted: (b * time) / g,
      kms: (b * C) / 1000,
      curve: [...steps(0, 95, 20), 97, 98, 99, 99.9].map((s) => ({
        speed: s,
        aboard: time / gamma(s / 100),
      })),
    };
  },
  examples: [
    {
      title: '80% of light speed',
      inputs: { speed: 80, time: 10 },
      outputs: { aboard: 6, gamma: 1.6666667, saved: 4, contracted: 4.8 },
    },
    {
      title: '99% of light speed',
      inputs: { speed: 99, time: 5 },
      outputs: { gamma: 7.08881, aboard: 0.705337 },
      tolerance: 0.00001,
    },
    { title: 'Standing still', inputs: { speed: 0, time: 3 }, outputs: { aboard: 3, gamma: 1 } },
  ],
});
