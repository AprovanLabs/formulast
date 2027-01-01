import { defineFormula, f, steps } from 'formulast';

export default defineFormula({
  title: 'Spring oscillation',
  summary: 'Finds the period, frequency, and peak speed of a mass oscillating on a spring.',
  about:
    'A mass on an ideal spring moves back and forth with a period set only by the mass and the stiffness. Pulling it farther raises the speed and the stored energy but leaves the period unchanged. The spring is treated as weightless and undamped. This covers motion; sizing a coil spring is a separate question.',
  tags: [
    'spring',
    'hookes law',
    'oscillation',
    'simple harmonic motion',
    'period',
    'frequency',
    'how fast does a spring bounce',
  ],
  equation: 'T = 2π·√(m ÷ k)\nω = √(k ÷ m)\nE = ½·k·A²\nv max = A·ω\nx(t) = A·cos(ω·t)',
  inputs: {
    mass: f.number({ label: 'Mass', unit: 'kg', min: 1e-6, max: 1e9 }),
    stiffness: f.number({ label: 'Spring constant', unit: 'N/m', min: 1e-3, max: 1e12 }),
    amplitude: f.number({
      label: 'Amplitude',
      unit: 'cm',
      min: 0,
      max: 1e5,
      default: 5,
      help: 'Distance from the rest position to one end of the motion.',
    }),
  },
  outputs: {
    period: f.number({ label: 'Period', unit: 's' }),
    frequency: f.number({ label: 'Frequency', unit: 'Hz' }),
    angular: f.number({ label: 'Angular frequency', unit: 'rad/s' }),
    energy: f.number({ label: 'Stored energy', unit: 'J' }),
    maxSpeed: f.number({ label: 'Peak speed', unit: 'm/s' }),
    maxForce: f.number({ label: 'Peak force', unit: 'N' }),
    stretch: f.number({ label: 'Stretch when hanging at rest', unit: 'cm' }),
    motion: f.table({
      label: 'Position over time',
      columns: {
        t: f.number({ label: 'Time', unit: 's' }),
        x: f.number({ label: 'Position', unit: 'cm' }),
      },
    }),
  },
  chart: { type: 'line', table: 'motion', x: 't', y: ['x'], title: 'Two full oscillations' },
  compute: ({ mass, stiffness: k, amplitude }) => {
    const w = Math.sqrt(k / mass);
    const period = (2 * Math.PI) / w;
    const A = amplitude / 100;
    return {
      period,
      frequency: 1 / period,
      angular: w,
      energy: 0.5 * k * A * A,
      maxSpeed: A * w,
      maxForce: k * A,
      stretch: ((mass * 9.80665) / k) * 100,
      motion: steps(0, 2 * period, 49).map((t) => ({ t, x: amplitude * Math.cos(w * t) })),
    };
  },
  examples: [
    {
      title: 'Lab spring',
      inputs: { mass: 0.5, stiffness: 200, amplitude: 5 },
      outputs: { period: 0.314159, frequency: 3.1831, energy: 0.25, maxSpeed: 1, maxForce: 10 },
      tolerance: 0.00001,
    },
    {
      title: 'One corner of a car',
      inputs: { mass: 400, stiffness: 40000, amplitude: 3 },
      outputs: { angular: 10, frequency: 1.59155, energy: 18, maxSpeed: 0.3 },
      tolerance: 0.00001,
    },
  ],
});
